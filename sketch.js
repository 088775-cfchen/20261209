// sketch.js：p5.js 數圓圈畫布（隨機畫 4～9 個不重疊圓圈，點擊從 1 開始依序編號）
let circles = [];
let nextNumber = 1;
let feedbackState = 'normal'; // 'normal' | 'correct' | 'wrong'
let lastPointerTime = 0;

const PALETTE = [
  '#FF7043', // 橘紅
  '#FFCA28', // 亮黃
  '#26A69A', // 青綠
  '#42A5F5', // 天藍
  '#AB47BC', // 粉紫
  '#EC407A'  // 桃粉
];

function setup() {
  const holder = document.getElementById('canvas-holder');
  const w = Math.min(540, holder ? holder.clientWidth || 500 : 500);
  const h = 340;
  const cnv = createCanvas(w, h);
  cnv.parent('canvas-holder');
  textAlign(CENTER, CENTER);
  textFont('Noto Sans TC, Microsoft JhengHei, sans-serif');

  generateNextRound();
}

function windowResized() {
  const holder = document.getElementById('canvas-holder');
  if (!holder) return;
  const newW = Math.min(540, Math.max(280, holder.clientWidth));
  if (Math.abs(newW - width) > 10) {
    resizeCanvas(newW, height);
    generateNextRound();
  }
}

function draw() {
  background('#FFFDF7');

  // 畫出所有圓圈
  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];

    // 決定圓圈顏色
    let fillColor = c.color;
    if (feedbackState === 'correct') {
      fillColor = '#43A047';
    } else if (feedbackState === 'wrong') {
      fillColor = '#E53935';
    } else if (c.number !== null) {
      fillColor = '#1E88E5';
    }

    // 陰影與圓本體
    noStroke();
    fill(0, 0, 0, 25);
    circle(c.x + 3, c.y + 4, c.r * 2);

    stroke('#FFFFFF');
    strokeWeight(4);
    fill(fillColor);
    circle(c.x, c.y, c.r * 2);

    // 若已被小朋友點過，在圓圈中央顯示數字（從 1 開始）
    if (c.number !== null) {
      noStroke();
      fill('#FFFFFF');
      textStyle(BOLD);
      textSize(c.r * 0.95);
      text(c.number, c.x, c.y + 2);
    }
  }

  // 底部提示文字
  noStroke();
  fill('#78909C');
  textStyle(NORMAL);
  textSize(15);
  text('用手指或滑鼠點點看每個圓圈，會出現數字喔！', width / 2, height - 16);
}

// 電腦滑鼠點擊
function mousePressed() {
  handlePointer(mouseX, mouseY);
}

// 手機和平板觸控
function touchStarted() {
  if (touches && touches.length > 0) {
    handlePointer(touches[0].x, touches[0].y);
  } else {
    handlePointer(mouseX, mouseY);
  }
  // 只有在點到畫布內時才阻止預設捲動
  if (mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height) {
    return false;
  }
}

// 統一處理點擊與觸控（防止手機同時觸發 touch 與 mouse 導致連點）
function handlePointer(px, py) {
  const now = millis();
  if (now - lastPointerTime < 150) return;
  if (px < 0 || px > width || py < 0 || py > height) return;
  lastPointerTime = now;

  // 從上層圓圈開始檢查是否點中
  for (let i = circles.length - 1; i >= 0; i--) {
    const c = circles[i];
    const d = dist(px, py, c.x, c.y);
    if (d <= c.r) {
      // 尚未計數過的圓圈才給予新數字（從 1 開始）
      if (c.number === null) {
        c.number = nextNumber;
        nextNumber++;
        updateCountBadge();
      }
      break;
    }
  }
}

// 產生新一題（隨機 4～9 個不重疊圓圈）並同步給 H5P
function generateNextRound() {
  circles = [];
  nextNumber = 1;
  feedbackState = 'normal';
  updateCountBadge();

  const totalCircles = floor(random(4, 10)); // 4 到 9 個
  const minR = width < 380 ? 24 : 30;
  const maxR = width < 380 ? 32 : 40;
  const padding = 14; // 圓圈之間保留安全間距，確保絕對不重疊
  const bottomSafe = 34;

  let attempts = 0;
  while (circles.length < totalCircles && attempts < 3000) {
    attempts++;
    const r = random(minR, maxR);
    const x = random(r + 12, width - r - 12);
    const y = random(r + 12, height - r - bottomSafe);

    let overlapped = false;
    for (let other of circles) {
      if (dist(x, y, other.x, other.y) < r + other.r + padding) {
        overlapped = true;
        break;
      }
    }

    if (!overlapped) {
      circles.push({
        x: x,
        y: y,
        r: r,
        color: PALETTE[circles.length % PALETTE.length],
        number: null
      });
    }
  }

  // 把實際圓圈數量傳給 bridge.js，讓 H5P 是非題同步出題
  if (window.GameBridge) {
    window.GameBridge.syncCircleQuestion(circles.length);
  }
}

// 作答後幫尚未點到的圓圈補上數字並變色，方便小朋友核對
function revealAllCircleNumbers(isCorrect) {
  feedbackState = isCorrect ? 'correct' : 'wrong';
  for (let c of circles) {
    if (c.number === null) {
      c.number = nextNumber;
      nextNumber++;
    }
  }
  updateCountBadge();
}

function updateCountBadge() {
  const badge = document.getElementById('count-badge');
  if (badge) {
    badge.textContent = `已數：${nextNumber - 1} 個`;
  }
}

window.generateNextRound = generateNextRound;
window.revealAllCircleNumbers = revealAllCircleNumbers;