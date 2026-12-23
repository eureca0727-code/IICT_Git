// One dot is one weather record. Only dots in the air are kept; landed ones are painted onto the ground.

const CELL = 2;
const GRAVITY = 1500;
const TOP_SPEED = 620;
const JUNCTION_LOSS = 0.8;

function easeSpread(t) {
  return t * t * (3 - 2 * t);
}

class Drop {
  constructor(row, shade) {
    const { ramps, leaf, startX, landY, endX } = channels.route(row);
    this.ramps = ramps;
    this.leaf = leaf;
    this.landY = landY;
    this.endX = endX;
    this.shade = shade;
    this.x = startX;
    this.y = random(-80, -4);
    this.speed = random(420, 560);
    this.phase = "sky";
    this.ramp = 0;
    this.along = 0;
    this.lift = random(-1, 1); // where across the pipe this dot flows
  }

  // Returns true when the dot has reached the ground.
  update(dt) {
    if (this.phase === "sky") {
      this.y += this.speed * dt;
      if (this.y >= this.landY) {
        this.phase = "slope";
        this.speed = random(200, 280);
      }
      return false;
    }
    if (this.phase === "slope") {
      this.ride(dt);
      return false;
    }
    // Off the end of the ramp: arc towards its own spot on the pile, wherever the pile has reached.
    this.speed += GRAVITY * dt;
    this.y += this.speed * dt;
    const target = ground.surface(this.endX);
    const t = constrain((this.y - this.leapY) / max(target - this.leapY, 8), 0, 1);
    this.x = lerp(this.leapX, this.endX, easeSpread(t));
    return this.y >= target;
  }

  // Gravity pulls harder on steeper ramps. Each junction takes a little speed away.
  ride(dt) {
    let ramp = this.ramps[this.ramp];
    this.speed = min(this.speed + GRAVITY * ramp.steepness * dt, TOP_SPEED);
    this.along += this.speed * dt;
    while (this.along >= ramp.length) {
      this.along -= ramp.length;
      this.ramp++;
      this.speed *= JUNCTION_LOSS;
      if (this.ramp === this.ramps.length) {
        this.phase = "leap";
        this.leapX = this.x;
        this.leapY = this.y;
        this.speed = random(40, 320); // varied, so the dots don't fall in rows
        return;
      }
      ramp = this.ramps[this.ramp];
    }
    const t = this.along / ramp.length;
    const rise = ramp.isPipe
      ? this.lift * (ramp.thickness / 2 - WALL - DOT)
      : 1.5 + abs(this.lift) * ramp.thickness;
    this.x = lerp(ramp.x0, ramp.x1, t) + ramp.normalX * rise;
    this.y = lerp(ramp.y0, ramp.y1, t) + ramp.normalY * rise;
  }
}

// Heights of the piled dots, one column per cell. A dot rolls to a lower neighbour inside its basin.
class Ground {
  constructor() {
    this.heights = new Array(ceil(width / CELL)).fill(0);
    this.landed = 0;
  }

  column(x) {
    return constrain(floor(x / CELL), 0, this.heights.length - 1);
  }

  surface(x) {
    return FLOOR - this.heights[this.column(x)] * CELL;
  }

  settle(drop) {
    const first = ceil(drop.leaf.x0 / CELL);
    const last = max(floor(drop.leaf.x1 / CELL) - 1, first);
    let spot = constrain(this.column(drop.endX), first, last);
    for (const offset of [-1, 1, -2, 2]) {
      const candidate = constrain(spot + offset, first, last);
      if (this.heights[candidate] < this.heights[spot]) spot = candidate;
    }
    this.heights[spot]++;
    this.landed++;
    drop.leaf.landed = (drop.leaf.landed || 0) + 1;
    scenery.fill(sunShades[drop.shade]);
    scenery.rect(spot * CELL, FLOOR - this.heights[spot] * CELL, CELL, CELL);
  }
}
