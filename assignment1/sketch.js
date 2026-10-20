let img;

function preload() {
  img = loadImage('photo.jpg');
}

function setup() {
  img.resize(400, 600);
  createCanvas(img.width, img.height);
  background(255);
  noStroke();

  sky(0, 123, width, 135);
  forest(0, 123, width, 135, 0, 300, width, 348);
  grass(0, 300, width, 348);
}

// 두 점을 지나는 직선에서 x일 때 y값
function lineY(x, x1, y1, x2, y2) {
  let m = (y2 - y1) / (x2 - x1);
  return y1 + m * (x - x1);
}

function sky(x1, y1, x2, y2) {
  let num = 3000;
  for (let i = 0; i < num; i++) {
    let x = random(width);
    let yEnd = lineY(x, x1, y1, x2, y2);
    let y = random(0, yEnd);

    let c = img.get(x, y);
    fill(c);

    let d = random(6, 20);
    circle(x, y, d);
  }
}

function forest(tx1, ty1, tx2, ty2, bx1, by1, bx2, by2) {
  let num = 6400;
  for (let i = 0; i < num; i++) {
    let x = random(width);
    let yStart = lineY(x, tx1, ty1, tx2, ty2);
    let yEnd = lineY(x, bx1, by1, bx2, by2);
    let y = random(yStart, yEnd);

    let c = img.get(x, y);
    fill(c);

    let w = random(3, 8);
    let h = random(15, 35); 
    rectMode(CENTER);
    rect(x, y, w, h);
  }
}

function grass(x1, y1, x2, y2) {
  let num = 24000;
  for (let i = 0; i < num; i++) {
    let x = random(width);
    let yStart = lineY(x, x1, y1, x2, y2);
    let y = random(yStart, height);

    let c = img.get(x, y);
    fill(c);

    let w = random(2, 5);
    let h = random(10, 22);

    push();
    translate(x, y);
    rotate(random(-PI / 6, PI / 6));
    ellipse(0, 0, w, h);
    pop();
  }
}