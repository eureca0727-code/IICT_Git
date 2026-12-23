// What If It Existed? — Endless Stairs
// 펜로즈 계단의 원리: 등각 투영에서는 (1,1,1) 방향의 이동이 화면에 보이지 않는다.
// 계단은 실제로 매 칸 올라가지만, 그만큼 시선 방향으로 밀려나서 고리가 닫혀 보인다.
// 공 하나가 위에서 떨어져, 그 계단을 끝없이 굴러 내려간다.
// 드래그: 계단을 기울인다 — 기울인 만큼 공이 빨라지고, 기울인 쪽으로 구른다
// SPACE: 공 추가

// 각 구간: [방향x, 방향y, 계단 수]
const FLIGHTS = [[1, 0, 7], [0, 1, 7], [-1, 0, 3], [0, -1, 3]];
let steps = [];
let H, U;
let walkers = [];
let dirSign = -1;   // -1: 내려가기, +1: 오르기
let tilt = 0;       // 기울기(라디안)
const MAX_TILT = 0.6;

function setup() {
  createCanvas(windowWidth, windowHeight);
  build();
  walkers.push(newBall(0));
}

// 공: 화면 위쪽 높이에서 시작해 떨어진 뒤 구르기 시작
function newBall(k) {
  return { s: k, speed: random(0.8, 1.2), drop: 12, vz: 0, roll: 0 };
}

function build() {
  steps = [];
  let n = 0;
  for (const f of FLIGHTS) n += f[2];
  const netX = FLIGHTS.reduce((a, f) => a + f[0] * f[2], 0);
  H = netX / n;                 // 닫히는 조건: 수평 이동 합 = 높이 합
  let x = 0, y = 0, z = 0;
  for (const f of FLIGHTS) {
    for (let k = 0; k < f[2]; k++) {
      steps.push({ x, y, z });
      x += f[0]; y += f[1]; z += H;
    }
  }
  U = min(width, height) / 15;
}

// 등각 투영
function proj(x, y, z) {
  return createVector((x - y) * 0.866 * U, ((x + y) * 0.5 - z) * U);
}

function quad4(a, b, c, d) {
  beginShape();
  vertex(a.x, a.y); vertex(b.x, b.y); vertex(c.x, c.y); vertex(d.x, d.y);
  endShape(CLOSE);
}

function drawBox(x, y, z, sz, dep) {
  const h = sz / 2;
  const P = (dx, dy, dz) => proj(x + dx, y + dy, z + dz);
  stroke(0);
  strokeWeight(1.4);
  strokeJoin(ROUND);
  fill(255);
  quad4(P(h, -h, 0), P(h, h, 0), P(h, h, -dep), P(h, -h, -dep));   // +x 면
  quad4(P(-h, h, 0), P(h, h, 0), P(h, h, -dep), P(-h, h, -dep));   // +y 면
  quad4(P(-h, -h, 0), P(h, -h, 0), P(h, h, 0), P(-h, h, 0));       // 윗면
}

function draw() {
  background(255);
  let cx = 0, cy = 0;
  for (const s of steps) { const p = proj(s.x, s.y, s.z); cx += p.x; cy += p.y; }
  translate(width / 2, height / 2);
  rotate(tilt);
  translate(-cx / steps.length, -cy / steps.length + U * 0.6);

  // 기울기 → 속도와 방향
  if (abs(tilt) > 0.01) dirSign = tilt > 0 ? -1 : 1;
  const spd = 0.025 + abs(tilt) * 0.12;

  const n = steps.length;
  for (const w of walkers) {
    if (w.drop > 0) {                    // 떨어지는 중
      w.vz += 0.025;
      w.drop = max(0, w.drop - w.vz);
      continue;
    }
    w.s = ((w.s + spd * w.speed * dirSign) % n + n) % n;
    w.roll += spd * 5 * w.speed * dirSign;
  }

  const items = [];
  for (const s of steps) items.push({ d: s.x + s.y + s.z, f: () => drawBox(s.x, s.y, s.z, 1, 2.2) });
  for (const w of walkers) {
    const p = walkerPos(w);
    items.push({ d: p.x + p.y + p.z + 0.6, f: () => drawWalker(p) });
  }
  items.sort((a, b) => a.d - b.d);
  for (const it of items) it.f();
}

function walkerPos(w) {
  const n = steps.length;
  const k = floor(w.s);
  const f = w.s - k;
  const a = steps[k];
  const nb = steps[(k + 1) % n];
  let bx = nb.x, by = nb.y, bz = nb.z;
  if (k === n - 1) {            // 이음매: 시선 방향으로 보정 (화면상 같은 자리)
    const sh = a.z + H - nb.z;
    bx += sh; by += sh; bz += sh;
  }
  // 디딤판 위를 굴러가다가(수평) 모서리에서 아래 칸으로 부드럽게 내려간다
  const t = f;
  const zt = f < 0.55 ? 0 : easeInOut((f - 0.55) / 0.45);
  if (w.drop > 0) return { x: a.x, y: a.y, z: a.z + w.drop, roll: w.roll };
  return {
    x: lerp(a.x, bx, t), y: lerp(a.y, by, t),
    z: lerp(a.z, bz, zt),
    roll: w.roll
  };
}

function drawWalker(p) {
  const r = 0.2;
  const c = proj(p.x, p.y, p.z + r);
  const R = r * U * 1.15;
  noStroke();
  fill(0);
  circle(c.x, c.y, R * 2);
  // 구르는 게 보이도록 안쪽에 흰 선 하나
  stroke(255);
  strokeWeight(1.3);
  const ax = cos(p.roll) * R * 0.6, ay = sin(p.roll) * R * 0.6;
  line(c.x - ax, c.y - ay, c.x + ax, c.y + ay);
}

function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - pow(-2 * t + 2, 2) / 2; }

function keyPressed() {
  if (key === ' ') walkers.push(newBall(floor(random(steps.length))));
}

function mouseDragged() {
  tilt = constrain(tilt + movedX * 0.004 - movedY * 0.002, -MAX_TILT, MAX_TILT);
}

function windowResized() { resizeCanvas(windowWidth, windowHeight); build(); }
