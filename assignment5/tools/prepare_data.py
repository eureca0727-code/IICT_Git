"""Train one LightGBM tree on public NOAA GFS data and write the files the sketch reads.

Usage: python tools/prepare_data.py <folder with base.parquet and clouds.parquet> <output folder>

Writes drops.csv (the raindrops) and model.json (the tree they fall through).
"""

import json
import sys
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd

SOURCE, OUT = Path(sys.argv[1]), Path(sys.argv[2])
FEATURES = [
    {"key": "sun", "name": "해 높이", "unit": "°", "digits": 0, "min": -20, "max": 80, "step": 1},
    {"key": "cloud", "name": "구름", "unit": "%", "digits": 0, "min": 0, "max": 100, "step": 1},
    {"key": "low", "name": "낮은 구름", "unit": "%", "digits": 0, "min": 0, "max": 100, "step": 1},
]
KEYS = [f["key"] for f in FEATURES]
TRAIN_END, TEST_END = "2024-06-01", "2025-06-01"
LEAVES, MIN_LEAF, DROPS, TRAIN_SAMPLE, SEED = 8, 4000, 50000, 30000, 7


def sun_elevation(times: pd.Series, lat: pd.Series, lon: pd.Series) -> np.ndarray:
    """Solar elevation in degrees (Spencer's formulas for declination and the equation of time)."""
    utc = times.dt.tz_convert("UTC")
    hours = utc.dt.hour + utc.dt.minute / 60
    g = 2 * np.pi * (utc.dt.dayofyear - 1 + (hours - 12) / 24) / 365
    decl = (
        0.006918 - 0.399912 * np.cos(g) + 0.070257 * np.sin(g) - 0.006758 * np.cos(2 * g)
        + 0.000907 * np.sin(2 * g) - 0.002697 * np.cos(3 * g) + 0.00148 * np.sin(3 * g)
    )
    eqtime = 229.18 * (
        0.000075 + 0.001868 * np.cos(g) - 0.032077 * np.sin(g) - 0.014615 * np.cos(2 * g) - 0.040849 * np.sin(2 * g)
    )
    hour_angle = np.radians((hours * 60 + eqtime + 4 * lon) / 4 - 180)
    phi = np.radians(lat)
    return np.degrees(np.arcsin(np.sin(phi) * np.sin(decl) + np.cos(phi) * np.cos(decl) * np.cos(hour_angle)))


def load() -> pd.DataFrame:
    long = pd.concat([pd.read_parquet(SOURCE / f"{name}.parquet") for name in ("base", "clouds")], ignore_index=True)
    wide = long.pivot_table(index=["end_kst", "lat", "lon"], columns="var", values="value").reset_index()
    wide["sun"] = sun_elevation(wide.end_kst - pd.Timedelta(minutes=90), wide.lat, wide.lon)
    wide["cloud"] = wide.TCDC.clip(0, 100)
    wide["low"] = wide.LCDC.clip(0, 100)
    wide["sunlight"] = wide.DSWRF.clip(lower=0)
    return wide.dropna(subset=[*KEYS, "sunlight"])


def compact(node: dict) -> dict:
    """Keep only what the sketch needs to route a drop."""
    if "leaf_value" in node:
        return {"leaf": node["leaf_index"], "value": round(node["leaf_value"], 1)}  # the tree's prediction
    return {
        "feature": node["split_feature"],
        "threshold": node["threshold"],  # rounding this moves drops into the wrong leaf
        "yes": compact(node["left_child"]),
        "no": compact(node["right_child"]),
    }


def depth(node: dict) -> int:
    return 0 if "leaf" in node else 1 + max(depth(node["yes"]), depth(node["no"]))


def leaves_left_to_right(node: dict) -> list[int]:
    return [node["leaf"]] if "leaf" in node else leaves_left_to_right(node["yes"]) + leaves_left_to_right(node["no"])


rows = load()
kst = rows.end_kst.dt.tz_localize(None)
train = rows[kst < TRAIN_END]
test = rows[(kst >= TRAIN_END) & (kst < TEST_END)]

booster = lgb.train(
    {
        "objective": "regression",
        "num_leaves": LEAVES,
        "learning_rate": 1.0,
        "min_data_in_leaf": MIN_LEAF,
        "seed": SEED,
        "deterministic": True,
        "force_col_wise": True,
        "verbosity": -1,
    },
    lgb.Dataset(train[KEYS], train.sunlight),
    num_boost_round=1,
)

tree = compact(booster.dump_model()["tree_info"][0]["tree_structure"])
OUT.mkdir(parents=True, exist_ok=True)
model = {
    "source": "NOAA GFS 1 degree, run 00 UTC of the previous day, 33-39N 124-131E (public, no copyright restriction)",
    "features": FEATURES,
    "periods": {"train": f"~ {TRAIN_END}", "test": f"{TRAIN_END} ~ {TEST_END}"},
    "tree": tree,
}
(OUT / "model.json").write_text(json.dumps(model, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

sample = test.sample(DROPS, random_state=SEED)  # stays shuffled, so the rain has no order
drops = pd.DataFrame(
    {
        "sun": sample.sun.round(3),
        "cloud": sample.cloud.round(2),
        "low": sample.low.round(2),
        "sunlight": sample.sunlight.round(1),
    }
)
drops.to_csv(OUT / "drops.csv", index=False)

# When a threshold is moved by hand, the new basins' predictions come from training data, as LightGBM's do.
learned = train.sample(TRAIN_SAMPLE, random_state=SEED)
pd.DataFrame(
    {
        "sun": learned.sun.round(3),
        "cloud": learned.cloud.round(2),
        "low": learned.low.round(2),
        "sunlight": learned.sunlight.round(1),
    }
).to_csv(OUT / "train_sample.csv", index=False)

# Expected drops per leaf, left to right, to compare with what the sketch counts.
leaf = booster.predict(drops[KEYS], pred_leaf=True).ravel()
order = leaves_left_to_right(tree)
counts = np.bincount(leaf, minlength=len(order))
means = [round(float(drops.sunlight[leaf == i].mean())) for i in order]
print("rows", len(rows), "train", len(train), "test", len(test), "drops", len(drops))
print("depth", depth(tree), "leaves", len(order))
print("expected counts", [int(counts[i]) for i in order])
print("mean sunlight", means)


def leaf_values(node: dict) -> list[float]:
    return [node["value"]] if "leaf" in node else leaf_values(node["yes"]) + leaf_values(node["no"])


print("leaf predictions", leaf_values(tree))
predicted = booster.predict(drops[KEYS])
print("mean error on the drops", round(float((drops.sunlight - predicted).abs().mean()), 2), "| no questions", round(float((drops.sunlight - train.sunlight.mean()).abs().mean()), 2))
print("smallest share", round(float(counts.min() / DROPS), 4), "| json KB", (OUT / "model.json").stat().st_size // 1024, "csv KB", (OUT / "drops.csv").stat().st_size // 1024)
