// Lays out the LightGBM tree as slides: every question is a peak with a ramp down each side.
// The basins at the bottom are as wide as the share of data that lands in them.

const MARGIN = 20;
const LANE_GAP = 16;
const FUNNEL_EDGE_Y = 48;
const FUNNEL_BOTTOM_Y = 118;
const ROOT_Y = 160;
const RAMP_END_Y = 450;
const FLOOR = 712;
const CHUTE_WIDTH = 20;
const WALL = 1.5;
const LABEL_GAP = 16;
const SLIDER_MIN_WIDTH = 96;
const SLIDER_TRACK = "#cfc3ae";

function goesYes(source, row) {
  return row[model.features[source.feature].key] <= source.threshold;
}

// Rounds the threshold down for reading. The drops still use the exact value.
function questionText(source) {
  const feature = model.features[source.feature];
  const scale = pow(10, feature.digits);
  const shown = floor(source.threshold * scale + 1e-9) / scale;
  return `${feature.name} ≤ ${shown}${feature.unit}`;
}

function makeBlank(rows) {
  return rows.reduce((sum, row) => sum + row.sunlight, 0) / max(rows.length, 1);
}

function makeRamp(x0, y0, x1, y1, thickness) {
  const length = dist(x0, y0, x1, y1);
  // The stream rides on the upper side of the ramp, so this normal points away from the rail.
  const side = x1 >= x0 ? 1 : -1;
  const normalX = (side * (y1 - y0)) / length;
  const normalY = (side * (x0 - x1)) / length;
  return { x0, y0, x1, y1, length, steepness: (y1 - y0) / length, thickness, normalX, normalY };
}

class Channels {
  constructor(tree, rows, trainRows) {
    this.rows = rows;
    this.trainRows = trainRows;
    this.overallMean = makeBlank(trainRows);
    this.deepest = 0;
    this.leaves = [];
    this.forks = [];
    this.root = this.build(tree, 0, null);
    this.levelGap = (RAMP_END_Y - ROOT_Y) / max(this.deepest, 1);
    this.layout();
  }

  // Everything that depends on the thresholds. It runs again whenever one is moved.
  layout() {
    for (const node of [...this.forks, ...this.leaves]) node.count = 0;
    for (const row of this.rows) this.count(row);
    this.tile(this.root, MARGIN, width - MARGIN);
    this.placeHeights(this.root);
    this.makeRamps(this.root, this.rows.length);
    this.chute = makeRamp(this.root.x, FUNNEL_BOTTOM_Y, this.root.x, ROOT_Y, CHUTE_WIDTH);
    this.chute.isPipe = true;
    this.predict();
  }

  isChanged() {
    return this.forks.some((fork) => fork.source.threshold !== fork.original);
  }

  restoreThresholds() {
    for (const fork of this.forks) fork.source.threshold = fork.original;
    this.layout();
  }

  leafOf(row) {
    let node = this.root;
    while (node.yes) node = goesYes(node.source, row) ? node.yes : node.no;
    return node;
  }

  // LightGBM's own values until a threshold moves; after that, the training average of each basin.
  predict() {
    if (this.isChanged()) {
      for (const leaf of this.leaves) {
        leaf.sum = 0;
        leaf.seen = 0;
      }
      for (const row of this.trainRows) {
        const leaf = this.leafOf(row);
        leaf.sum += row.sunlight;
        leaf.seen++;
      }
      for (const leaf of this.leaves) leaf.prediction = leaf.seen ? leaf.sum / leaf.seen : this.overallMean;
    } else {
      for (const leaf of this.leaves) leaf.prediction = leaf.source.value;
    }
  }

  build(source, depth, parent) {
    this.deepest = max(this.deepest, depth);
    const node = { source, depth, parent, count: 0 };
    if (source.leaf === undefined) {
      node.original = source.threshold;
      this.forks.push(node);
      node.yes = this.build(source.yes, depth + 1, node);
      node.no = this.build(source.no, depth + 1, node);
    } else {
      this.leaves.push(node);
    }
    return node;
  }

  count(row) {
    let node = this.root;
    node.count++;
    while (node.yes) {
      node = goesYes(node.source, row) ? node.yes : node.no;
      node.count++;
    }
  }

  // Each peak sits halfway between its two children, so the ramps never cross.
  tile(node, x0, x1) {
    node.x0 = x0;
    node.x1 = x1;
    if (node.yes) {
      const leftWidth = ((x1 - x0 - LANE_GAP) * node.yes.count) / max(node.count, 1);
      this.tile(node.yes, x0, x0 + leftWidth);
      this.tile(node.no, x0 + leftWidth + LANE_GAP, x1);
      node.x = (node.yes.x + node.no.x) / 2;
    } else {
      node.x = (x0 + x1) / 2;
    }
  }

  placeHeights(node) {
    node.y = node.yes ? ROOT_Y + node.depth * this.levelGap : RAMP_END_Y;
    if (node.yes) {
      this.placeHeights(node.yes);
      this.placeHeights(node.no);
    }
  }

  // A busier pipe is a wider pipe.
  makeRamps(node, total) {
    if (!node.yes) return;
    for (const child of [node.yes, node.no]) {
      child.rampIn = makeRamp(node.x, node.y, child.x, child.y, 8 + 12 * sqrt(child.count / total));
      child.rampIn.isPipe = true;
      this.makeRamps(child, total);
    }
  }

  funnelY(x) {
    const edge = x < this.root.x ? MARGIN : width - MARGIN;
    return map(x, edge, this.root.x, FUNNEL_EDGE_Y, FUNNEL_BOTTOM_Y);
  }

  // Which ramps one drop rides: the funnel where it lands, the short chute, then one ramp per question.
  route(row) {
    const startX = random(MARGIN, width - MARGIN);
    const landY = this.funnelY(startX);
    const ramps = [makeRamp(startX, landY, this.root.x, FUNNEL_BOTTOM_Y, 12), this.chute];
    let node = this.root;
    while (node.yes) {
      node = goesYes(node.source, row) ? node.yes : node.no;
      ramps.push(node.rampIn);
    }
    return { ramps, leaf: node, startX, landY, endX: random(node.x0 + 1, node.x1 - 1) };
  }

  drawRamps(layer) {
    layer.stroke(BAR);
    layer.strokeWeight(1);
    layer.strokeCap(ROUND);
    layer.line(MARGIN, FUNNEL_EDGE_Y, this.root.x, FUNNEL_BOTTOM_Y);
    layer.line(width - MARGIN, FUNNEL_EDGE_Y, this.root.x, FUNNEL_BOTTOM_Y);

    // Walls first, then every inside on top, so the joints open into one connected pipe.
    const pipes = [{ ramp: this.chute, wall: BAR }];
    for (const fork of this.forks) {
      pipes.push({ ramp: fork.yes.rampIn, wall: YES_RAMP }, { ramp: fork.no.rampIn, wall: NO_RAMP });
    }
    for (const { ramp, wall } of pipes) this.drawPipe(layer, ramp, wall, ramp.thickness, 0);
    for (const { ramp } of pipes) this.drawPipe(layer, ramp, PIPE_INSIDE, ramp.thickness - WALL * 2, 1);
    layer.strokeCap(ROUND);
    layer.noStroke();
  }

  // Round at the joint, so pipes merge there; square at the mouth, so the end stays open.
  drawPipe(layer, ramp, ink, weight, past) {
    const chute = ramp === this.chute;
    const jointX = chute ? ramp.x1 : ramp.x0;
    const jointY = chute ? ramp.y1 : ramp.y0;
    const mouthX = chute ? ramp.x0 : ramp.x1;
    const mouthY = chute ? ramp.y0 : ramp.y1;
    const stepX = (mouthX - jointX) / ramp.length;
    const stepY = (mouthY - jointY) / ramp.length;
    const backOff = ramp.thickness / 2;
    const neckX = mouthX - stepX * backOff;
    const neckY = mouthY - stepY * backOff;
    layer.stroke(ink);
    layer.strokeWeight(weight);
    layer.strokeCap(ROUND);
    layer.line(jointX, jointY, neckX, neckY);
    layer.strokeCap(SQUARE);
    layer.line(neckX, neckY, mouthX + stepX * past, mouthY + stepY * past);
  }

  drawLabels() {
    noStroke();
    fill(BAR);
    textStyle(NORMAL);
    textSize(12);
    for (const fork of this.forks) {
      // A question no data reaches has nothing to control, unless it is the one in hand.
      if (fork.count === 0 && fork !== this.held) {
        fork.slider = null;
        continue;
      }
      const words = questionText(fork.source);
      const wordWidth = max(textWidth(words), SLIDER_MIN_WIDTH);
      let left;
      let baseline;
      if (fork === this.held) {
        // The held slider stays put, so the handle doesn't run away from the mouse as the tree moves.
        ({ left, baseline } = fork.slider);
      } else if (!fork.parent) {
        left = fork.x + CHUTE_WIDTH / 2 + 8;
        baseline = fork.y - 16;
      } else if (fork.parent.x > fork.x) {
        left = fork.x - LABEL_GAP - wordWidth;
        baseline = fork.y - LABEL_GAP / 2;
      } else {
        // Near the right edge the words shift left and sit higher, clear of the incoming pipe.
        const room = width - 8 - wordWidth;
        left = min(fork.x + LABEL_GAP, room);
        baseline = fork.y - (fork.x + LABEL_GAP > room ? 26 : LABEL_GAP / 2);
      }
      noStroke();
      fill(BAR);
      textAlign(LEFT, BOTTOM);
      text(words, left, baseline);
      fork.slider = { left, baseline, right: left + wordWidth, y: baseline - 22 };
      this.drawSlider(fork);
    }
    textStyle(NORMAL);
    noStroke();
    fill(BAR);

    // The first fork explains the rule for all of them: left is yes, right is no.
    textSize(11);
    textAlign(CENTER, TOP);
    for (const [child, word] of [[this.root.yes, "예"], [this.root.no, "아니오"]]) {
      const t = 44 / child.rampIn.length;
      text(word, lerp(this.root.x, child.x, t), lerp(this.root.y, child.y, t) + child.rampIn.thickness / 2 + 4);
    }

    // What the model predicts for everything that lands in each basin.
    textAlign(LEFT, BOTTOM);
    textSize(12);
    text("트리 1개 예측 (W/m²)", MARGIN, FLOOR + 26);
    textAlign(CENTER, BOTTOM);
    for (const leaf of this.leaves) {
      if (leaf.count > 0) text(round(leaf.prediction), leaf.x, FLOOR + 26);
    }
  }

  knobX(fork, value) {
    const feature = model.features[fork.source.feature];
    return map(constrain(value, feature.min, feature.max), feature.min, feature.max, fork.slider.left, fork.slider.right);
  }

  drawSlider(fork) {
    const { left, right, y } = fork.slider;
    const x = this.knobX(fork, fork.source.threshold);
    const hovering = fork === this.held || fork === this.sliderAt(mouseX, mouseY);
    stroke(SLIDER_TRACK);
    strokeWeight(1);
    line(left, y, right, y);
    if (fork.source.threshold !== fork.original) {
      // A tick shows where LightGBM put this threshold.
      const tick = this.knobX(fork, fork.original);
      stroke(BAR);
      line(tick, y - 4, tick, y + 4);
    }
    noStroke();
    fill(BAR);
    circle(x, y, hovering ? 13 : 10);
  }

  sliderAt(mx, my) {
    return this.forks.find((fork) => {
      const s = fork.slider;
      return s && mx >= s.left - 9 && mx <= s.right + 9 && abs(my - s.y) <= 11;
    });
  }

  // The handle follows the mouse along the slider, in the feature's own steps.
  dragThreshold(fork, mx) {
    const feature = model.features[fork.source.feature];
    const { left, right } = fork.slider;
    const raw = map(constrain(mx, left, right), left, right, feature.min, feature.max);
    const value = Number((round(raw / feature.step) * feature.step).toFixed(feature.digits));
    if (value === fork.source.threshold) return false;
    fork.source.threshold = value;
    this.layout();
    return true;
  }
}
