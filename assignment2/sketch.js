const gap = 9;       
let A, s, speed, dotSize, ox, oy;
let t = 0;

function setup() {
  createCanvas(870, 455);
  noiseDetail(2, 0.4);
  mousePressed();
}

function mousePressed() {
  A       = random(200, 380);
  s       = random(0.0025, 0.004);
  speed   = random(0.001, 0.009);
  dotSize = random(1.2, 2.2);        
  ox      = random(1000);
  oy      = random(1000);
}

function draw() {
  background(0);
  stroke(255);
  strokeWeight(dotSize);
  const m = A * 0.6;                 
  for (let gy = -m; gy < height + m; gy += gap) {
    for (let gx = -m; gx < width + m; gx += gap) {
      const dx = (noise(gx * s + ox, gy * s + oy, t) - 0.35) * 2 * A;
      const dy = (noise(gx * s + ox + 40, gy * s + oy + 40, t) - 0.35) * 2 * A;
      point(gx + dx, gy + dy);
    }
  }
  t += speed;
}