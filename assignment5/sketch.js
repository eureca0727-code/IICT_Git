// Hold the mouse to make 50,000 weather records rain through a LightGBM tree.
// The redder a dot, the stronger its sunlight. Let go and the rain stops.
// When every dot has fallen, press again to start over.

const SCREEN_W = 1240;
const SCREEN_H = 760;
const BACKGROUND = "#f1e9da";
const BAR = "#3b322b";
const YES_RAMP = "#2b6aa3";
const NO_RAMP = "#a67c2a";
const PIPE_INSIDE = BACKGROUND;
const SUN_STOPS = ["#e2cdbb", "#e0705f", "#b00d1f"];
const SUN_MAX = 1000;
const SHADES = 48;
const DOT = 1.6;
const DROPS_PER_SECOND = 1400;

let model;
let table;
let rows = [];
let channels;
let ground;
let scenery;
let sunShades = [];
let falling = [];
let nextRow = 0;
let waiting = 0;

let trainTable;
let held = null; // the press is on a control, not rain. fork is the slider being dragged, if any
const RESET_BUTTON = { x: MARGIN, y: 110, w: 56, h: 20 };

function preload() {
  table = loadTable("data/drops.csv", "csv", "header");
  trainTable = loadTable("data/train_sample.csv", "csv", "header");
  model = loadJSON("data/model.json");
}

function readRows(source) {
  return source.getRows().map((row) => ({
    sun: row.getNum("sun"),
    cloud: row.getNum("cloud"),
    low: row.getNum("low"),
    sunlight: row.getNum("sunlight"),
  }));
}

function setup() {
  createCanvas(SCREEN_W, SCREEN_H);
  textFont("GowunBatang");
  document.fonts.load("13px GowunBatang");
  document.getElementById("notice").remove();
  for (let i = 0; i < SHADES; i++) {
    const t = i / (SHADES - 1);
    const pair = t < 0.5 ? [SUN_STOPS[0], SUN_STOPS[1], t * 2] : [SUN_STOPS[1], SUN_STOPS[2], t * 2 - 1];
    sunShades.push(lerpColor(color(pair[0]), color(pair[1]), pair[2]).toString("#rrggbb"));
  }
  rows = readRows(table);
  channels = new Channels(model.tree, rows, readRows(trainTable));
  scenery = createGraphics(SCREEN_W, SCREEN_H);
  restart();
}

function restart() {
  falling = [];
  nextRow = 0;
  waiting = 0;
  ground = new Ground();
  for (const leaf of channels.leaves) leaf.landed = 0;
  scenery.background(BACKGROUND);
  channels.drawRamps(scenery);
  scenery.fill(BAR);
  scenery.rect(MARGIN, FLOOR, SCREEN_W - 2 * MARGIN, 1.5);
}

function shadeOf(row) {
  return round(constrain(row.sunlight / SUN_MAX, 0, 1) * (SHADES - 1));
}

function draw() {
  const dt = min(deltaTime / 1000, 0.05);

  if (mouseIsPressed && !held) {
    waiting += DROPS_PER_SECOND * dt;
    while (waiting >= 1 && nextRow < rows.length) {
      falling.push(new Drop(rows[nextRow], shadeOf(rows[nextRow])));
      nextRow++;
      waiting--;
    }
    waiting = min(waiting, 1);
  }

  const inAir = [];
  for (const drop of falling) {
    if (drop.update(dt)) ground.settle(drop);
    else inAir.push(drop);
  }
  falling = inAir;

  image(scenery, 0, 0);
  drawDots();
  channels.held = held ? held.fork : null;
  channels.drawLabels();
  drawReset();
  drawColorKey();
  cursor(held && held.fork ? "grabbing" : channels.sliderAt(mouseX, mouseY) ? "grab" : ARROW);
}

// Appears only once a threshold has been moved.
function drawReset() {
  if (!channels.isChanged()) return;
  const { x, y } = RESET_BUTTON;
  const word = "되돌리기";
  noStroke();
  fill(BAR);
  textAlign(LEFT, BOTTOM);
  textSize(12);
  text(word, x, y + 15);
  stroke(BAR);
  strokeWeight(1);
  line(x, y + 17, x + textWidth(word), y + 17);
  noStroke();
}

// One line and three dots: pale, middle and dark.
function drawColorKey() {
  const right = SCREEN_W - MARGIN;
  const words = "진할수록 햇빛 강함";
  noStroke();
  fill(BAR);
  textAlign(RIGHT, BOTTOM);
  textSize(12);
  text(words, right, 128);
  const start = right - textWidth(words) - 42;
  [0, SHADES >> 1, SHADES - 1].forEach((shade, i) => {
    fill(sunShades[shade]);
    circle(start + i * 11, 122, 7);
  });
}

function onResetButton(mx, my) {
  const { x, y, w, h } = RESET_BUTTON;
  return channels.isChanged() && mx >= x && mx <= x + w && my >= y && my <= y + h;
}

// Grouping the dots by shade keeps thousands of them cheap to draw.
function drawDots() {
  const context = drawingContext;
  const groups = sunShades.map(() => []);
  for (const drop of falling) groups[drop.shade].push(drop);
  groups.forEach((group, shade) => {
    if (!group.length) return;
    context.fillStyle = sunShades[shade];
    context.beginPath();
    for (const drop of group) {
      context.moveTo(drop.x + DOT, drop.y);
      context.arc(drop.x, drop.y, DOT, 0, TWO_PI);
    }
    context.fill();
  });
}

function mousePressed() {
  const fork = channels.sliderAt(mouseX, mouseY);
  if (onResetButton(mouseX, mouseY)) {
    channels.restoreThresholds();
    restart();
    held = { fork: null };
  } else if (fork) {
    held = { fork };
    if (channels.dragThreshold(fork, mouseX)) restart();
  } else if (nextRow >= rows.length && falling.length === 0) {
    restart();
  }
}

function mouseDragged() {
  if (held && held.fork && channels.dragThreshold(held.fork, mouseX)) restart();
}

function mouseReleased() {
  held = null;
}

function keyPressed() {
  if (key === "r" || key === "R") restart();
}
