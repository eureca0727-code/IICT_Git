let lightOn;
let state;
let armX;
let armY;

function setup() {
  createCanvas(600, 600);
  reset();
}

function reset() {
  lightOn = false;
  state = "wait";
  armX = 600;
  armY = 300;
}

function draw() {
  //  움직이기
  if (state == "left") {
    armX = armX - 10;
    if (armX <= 290) {
      state = "down";
    }
  }

  if (state == "down") {
    armY = armY + 6;
    if (armY >= 418) {
      lightOn = false;
      state = "up";
    }
  }

  if (state == "up") {
    armY = armY - 6;
    if (armY <= 300) {
      state = "right";
    }
  }

  if (state == "right") {
    armX = armX + 10;
    if (armX >= 600) {
      state = "wait";
    }
  }

  // 그리기
  if (lightOn) {
    background(255);
    fill(0);
  } else {
    background(0);
    fill(255);
  }
  noStroke();

  // 바닥 상자
  rect(150, 500, 300, 100);

  // 팔
  rect(armX, armY, 1000, 20);
  rect(armX, armY, 20, 70);

  // 버튼
  if (mouseOnButton() && state == "wait") {
    fill(150);
  }
  if (lightOn) {
    rect(260, 488, 80, 12);
  } else {
    rect(260, 470, 80, 30);
  }
}

function mouseOnButton() {
  return mouseX > 260 && mouseX < 340 && mouseY > 470 && mouseY < 500;
}

function mousePressed() {
  if (mouseOnButton() && state == "wait") {
    lightOn = true;
    state = "left";
  }
}

function keyPressed() {
  reset();
}s