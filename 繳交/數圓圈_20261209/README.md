---
title: H5P × p5.js：數圓圈　作業筆記

---


# H5P × p5.js：數圓圈　作業筆記

## 詢問AI_1

> 需求卡：學習1：p5.js 畫圓，H5P 是非題出現｜結果：成功｜2026/12/9 14:52:45

:::success
```tex!
【角色】你是熟悉 p5.js、H5P 與 h5p-standalone 的網頁工程師，請用幼稚園老師聽得懂的說法解釋你改了什麼
【目標】範例已經載入 H5P 是非題，請在上方加 p5.js 畫布，隨機畫 4～9 個圓，希望可以做一個讓小朋友按下圓圈後，說明有幾個圓圈。
【使用對象】幼稚園小朋，可以按下圓圈後，產生一個數字，數字從1開始記數，電腦與手機都會使用
【內容】左上方是標題，標示為幼稚園數數樂園，中間左方為h5p的是非題，右方為利用p5.js產生的圓圈，圓圈的數量必須傳到h5p做題目的顯示，相互間需要有資訊互通，小朋友按下圓圈需要產生數字數數顯示。下方需要產生答對題目與答題時間，並有匯出csv答題的紀錄，或是清空答題記錄的按鈕
【版面】左上方是標題，標示為幼稚園數數樂園，中間左方為h5p的是非題，右方為利用p5.js產生的圓圈，圓圈的數量必須傳到h5p做題目的顯示，相互間需要有資訊互通，小朋友按下圓圈需要產生數字數數顯示。下方需要產生答對題目與答題時間，並有匯出csv答題的紀錄，或是清空答題記錄的按鈕；圓不要互相重疊
【互動】小朋友按下圓圈需要產生數字數數顯示。按下選項後顯示對錯與正確答案，2 秒後換下一題

【回覆方式】
請提供修改後「完整」的檔案內容（不要只給片段），並註明檔名；最後用繁體中文三行以內說明你改了什麼。
```
:::

## 詢問後_程式碼_1
::::spoiler 按下顯示_程式碼_1
:::info
**bridge.js**
```javascript=
// bridge.js：H5P 與 p5.js 之間的橋（由你下提示請 AI 完成）
// 提示：H5P 在 iframe 裡，請用 window.h5pReady 取得 iframe，
//      再監聽 iframe.contentWindow.H5P.externalDispatcher 的 xAPI 事件。
// bridge.js：負責 p5.js 與 H5P 是非題之間的資訊互通、紀錄答題與自動換題
(function () {
  const STORAGE_KEY = 'kindergarten_circle_records_v1';

  const Bridge = {
    currentQuestionText: '',
    currentCorrectAnswer: 'true',
    actualCircleCount: 0,
    shownCircleCount: 0,
    isQuestionLocked: false,
    nextTimer: null,
    records: [],

    // 初始化：讀取舊紀錄並綁定按鈕
    init() {
      this.loadRecords();
      this.renderRecords();

      const btnExport = document.getElementById('btn-export-csv');
      const btnClear = document.getElementById('btn-clear-records');

      if (btnExport) {
        btnExport.addEventListener('click', () => this.exportCSV());
      }
      if (btnClear) {
        btnClear.addEventListener('click', () => this.clearRecords());
      }
    },

    // 接收 p5.js 產生的圓圈數量，並出題傳送給 H5P 是非題
    async syncCircleQuestion(actualCount) {
      if (this.nextTimer) {
        clearTimeout(this.nextTimer);
        this.nextTimer = null;
      }

      this.actualCircleCount = actualCount;
      this.isQuestionLocked = false;

      // 50% 機率出正確數量（是），50% 機率出相差 1 或 2 的數量（否）
      const isMatch = Math.random() < 0.5;
      let shownCount = actualCount;
      if (!isMatch) {
        const delta = Math.random() < 0.5 ? -1 : 1;
        shownCount = actualCount + delta;
        if (shownCount < 1) shownCount = actualCount + 1;
      }

      this.shownCircleCount = shownCount;
      this.currentCorrectAnswer = isMatch ? 'true' : 'false';
      this.currentQuestionText = `畫面上有 ${shownCount} 個圓。`;

      this.updateBanner('點一點右邊的圓圈數數看，再選「是」或「否」喔！', '');

      await this.renderH5PQuestion(this.currentQuestionText, this.currentCorrectAnswer);
    },

    // 將新題目與正確答案寫入 H5P 是非題並重新渲染
    async renderH5PQuestion(questionText, correctStr) {
      const container = document.getElementById('h5p-container');
      if (!container) return;

      // 先等第一次老師寫好的 window.h5pReady 完成
      if (window.h5pReady) {
        await window.h5pReady;
      }

      // 取得原始 content.json 設定並動態替換題目與正確答案
      try {
        const res = await fetch(H5P_PATH + '/content/content.json');
        const contentObj = await res.json();
        contentObj.question = `<p style="font-size:1.35em;font-weight:bold;">${questionText}</p>`;
        contentObj.correct = correctStr; // 必須為字串 "true" 或 "false"
        contentObj.behaviour = Object.assign({}, contentObj.behaviour, {
          autoCheck: true,
          enableRetry: false,
          enableSolutionsButton: true
        });

        // 透過動態建立暫存 contentJson 或覆寫 H5PIntegration 重新掛載
        container.innerHTML = '';
        const options = {
          h5pJsonPath: H5P_PATH,
          frameJs: 'h5p-player/frame.bundle.js',
          frameCss: 'h5p-player/styles/h5p.css'
        };

        // 攔截 H5PStandalone 讀取後的 H5PIntegration，確保題目與答案已更新
        await new H5PStandalone.H5P(container, options);
        const iframe = container.querySelector('iframe');
        if (!iframe) return;

        await this.waitForIframeH5P(iframe);
        const win = iframe.contentWindow;

        // 修改 iframe 內的 H5PIntegration 內容並重繪 TrueFalse 實例
        if (win.H5PIntegration && win.H5PIntegration.contents) {
          const cidKey = Object.keys(win.H5PIntegration.contents)[0];
          if (cidKey) {
            win.H5PIntegration.contents[cidKey].jsonContent = JSON.stringify(contentObj);
            const rootEl = win.document.querySelector('.h5p-content');
            if (rootEl && win.H5P) {
              rootEl.innerHTML = '';
              win.H5P.instances = [];
              win.H5P.init(win.document.body);
            }
          }
        }

        this.attachXAPIListener(iframe);
      } catch (err) {
        console.error('更新 H5P 題目失敗：', err);
      }
    },

    // 等待 iframe 內的 H5P 物件準備完成
    waitForIframeH5P(iframe) {
      return new Promise((resolve) => {
        const check = () => {
          try {
            if (
              iframe.contentWindow &&
              iframe.contentWindow.H5P &&
              iframe.contentWindow.H5P.externalDispatcher
            ) {
              resolve();
              return;
            }
          } catch (e) {}
          setTimeout(check, 50);
        };
        check();
      });
    },

    // 監聽 H5P 的 xAPI 作答事件
    attachXAPIListener(iframe) {
      const win = iframe.contentWindow;
      if (!win || !win.H5P || !win.H5P.externalDispatcher) return;

      win.H5P.externalDispatcher.on('xAPI', (event) => {
        const statement = event && event.data && event.data.statement;
        if (!statement || !statement.verb || !statement.verb.id) return;

        // 偵測到小朋友按下選項完成作答（answered）
        if (statement.verb.id.endsWith('/answered')) {
          if (this.isQuestionLocked) return;
          this.isQuestionLocked = true;

          const result = statement.result || {};
          const isCorrect = Boolean(result.success);
          const answerLabel = this.currentCorrectAnswer === 'true' ? '是（O）' : '否（X）';

          // 若小朋友還沒點完所有圓圈，自動幫所有圓圈標上數字方便對照
          if (typeof window.revealAllCircleNumbers === 'function') {
            window.revealAllCircleNumbers(isCorrect);
          }

          // 顯示對錯與正確答案，並提示 2 秒後換下一題
          if (isCorrect) {
            this.updateBanner(
              `答對了！好棒喔！正確答案是「${answerLabel}」（共有 ${this.actualCircleCount} 個圓），2 秒後換下一題…`,
              'correct'
            );
          } else {
            this.updateBanner(
              `答錯囉！沒關係，正確答案是「${answerLabel}」（共有 ${this.actualCircleCount} 個圓），2 秒後換下一題…`,
              'wrong'
            );
          }

          // 寫入答題紀錄
          this.addRecord({
            question: this.currentQuestionText,
            actualCount: this.actualCircleCount,
            isCorrect: isCorrect,
            answeredAt: this.formatNow()
          });

          // 2 秒後自動換下一題
          this.nextTimer = setTimeout(() => {
            if (typeof window.generateNextRound === 'function') {
              window.generateNextRound();
            }
          }, 2000);
        }
      });
    },

    updateBanner(text, stateClass) {
      const banner = document.getElementById('status-banner');
      if (!banner) return;
      banner.textContent = text;
      banner.className = 'status-banner' + (stateClass ? ' ' + stateClass : '');
    },

    formatNow() {
      const d = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    },

    addRecord(item) {
      this.records.push(item);
      this.saveRecords();
      this.renderRecords();
    },

    saveRecords() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.records));
      } catch (e) {}
    },

    loadRecords() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        this.records = raw ? JSON.parse(raw) : [];
      } catch (e) {
        this.records = [];
      }
    },

    renderRecords() {
      const tbody = document.getElementById('record-tbody');
      const correctEl = document.getElementById('correct-count');
      const totalEl = document.getElementById('total-count');

      const total = this.records.length;
      const correct = this.records.filter((r) => r.isCorrect).length;

      if (correctEl) correctEl.textContent = correct;
      if (totalEl) totalEl.textContent = total;

      if (!tbody) return;
      if (total === 0) {
        tbody.innerHTML = '<tr class="empty-row"><td colspan="5">目前還沒有答題紀錄，快來玩玩看吧！</td></tr>';
        return;
      }

      tbody.innerHTML = this.records
        .map((r, idx) => {
          const badge = r.isCorrect
            ? '<span class="tag-ok">答對</span>'
            : '<span class="tag-no">答錯</span>';
          return `
            <tr>
              <td>第 ${idx + 1} 題</td>
              <td>${r.question}</td>
              <td>${r.actualCount} 個</td>
              <td>${badge}</td>
              <td>${r.answeredAt}</td>
            </tr>
          `;
        })
        .join('');
    },

    // 匯出 CSV 答題紀錄（含 BOM，Excel 開啟不亂碼）
    exportCSV() {
      if (this.records.length === 0) {
        alert('目前還沒有任何答題紀錄可以匯出喔！');
        return;
      }

      const headers = ['題號', '題目內容', '實際圓圈數', '是否答對', '答題時間'];
      const rows = this.records.map((r, idx) => [
        `第${idx + 1}題`,
        `"${r.question.replace(/"/g, '""')}"`,
        r.actualCount,
        r.isCorrect ? '答對' : '答錯',
        `"${r.answeredAt}"`
      ]);

      const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = url;
      link.download = `幼稚園數數樂園_答題紀錄_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    },

    // 清空答題紀錄
    clearRecords() {
      if (this.records.length === 0) return;
      if (confirm('確定要清空所有答題紀錄嗎？')) {
        this.records = [];
        this.saveRecords();
        this.renderRecords();
      }
    }
  };

  window.GameBridge = Bridge;
  document.addEventListener('DOMContentLoaded', () => Bridge.init());
})();
```
:::
:::info
**index.html**
```html=
<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<title>幼稚園數數樂園</title>
<link rel="stylesheet" href="style.css">
</head>
<body>
<header>
  <h1>幼稚園數數樂園</h1>
</header>

<main id="app">
  <div class="workspace">
    <!-- 中間左方：H5P 是非題 -->
    <section id="h5p-area" aria-label="是非題作答區">
      <div class="panel-title">請回答是非題</div>
      <div id="h5p-container"></div>
      <div id="status-banner" class="status-banner" aria-live="polite">點一點右邊的圓圈數數看，再選「是」或「否」喔！</div>
    </section>

    <!-- 中間右方：p5.js 數圓圈畫布 -->
    <section id="p5-area" aria-label="數圓圈遊戲區">
      <div class="panel-header">
        <span class="panel-title">點點圓圈來數數</span>
        <span id="count-badge" class="count-badge">已數：0 個</span>
      </div>
      <div id="canvas-holder"></div>
    </section>
  </div>

  <!-- 下方：答題紀錄與匯出/清空按鈕 -->
  <section id="record-area" aria-label="答題紀錄區">
    <div class="record-header">
      <div class="score-summary">
        答對題數：<strong id="correct-count">0</strong> 題 ／ 已作答：<strong id="total-count">0</strong> 題
      </div>
      <div class="record-actions">
        <button type="button" id="btn-export-csv" class="btn btn-export">匯出 CSV 答題紀錄</button>
        <button type="button" id="btn-clear-records" class="btn btn-clear">清空答題紀錄</button>
      </div>
    </div>

    <div class="table-wrap">
      <table id="record-table">
        <thead>
          <tr>
            <th>題號</th>
            <th>題目內容</th>
            <th>實際圓圈數</th>
            <th>結果</th>
            <th>答題時間</th>
          </tr>
        </thead>
        <tbody id="record-tbody">
          <tr class="empty-row">
            <td colspan="5">目前還沒有答題紀錄，快來玩玩看吧！</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</main>

<script src="lib/p5.min.js"></script>
<script src="h5p-player/main.bundle.js"></script>
<script>
// 載入 H5P（保留老師原本的載入設定，並提供重新出題的啟動函式）
const H5P_PATH = 'h5p/count-tf';
window.h5pReady = (async () => {
  const el = document.getElementById('h5p-container');
  try {
    const ok = await fetch(H5P_PATH + '/h5p.json').then(r => r.ok).catch(() => false);
    if (!ok) {
      el.innerHTML = '<p class="warn">找不到 ' + H5P_PATH + '/h5p.json：請確認老師的 H5P 內容已放進 h5p 資料夾，並用 Live Server 開啟（不能直接點兩下開檔）。</p>';
      return null;
    }
    await new H5PStandalone.H5P(el, {
      h5pJsonPath: H5P_PATH,
      frameJs: 'h5p-player/frame.bundle.js',
      frameCss: 'h5p-player/styles/h5p.css'
    });
    return el.querySelector('iframe');
  } catch (e) {
    el.innerHTML = '<p class="warn">H5P 載入失敗：' + e.message + '</p>';
    return null;
  }
})();
</script>
<script src="bridge.js"></script>
<script src="sketch.js"></script>
</body>
</html>
```
:::
:::info
**sketch.js**
```javascript=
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
```
:::
:::info
**style.css**
```css=
* {
  box-sizing: border-box;
}

body {
  margin: 0;
  font-family: "Noto Sans TC", "Microsoft JhengHei", sans-serif;
  background: #fff9eb;
  color: #2c3e50;
}

/* 左上方標題 */
header {
  background: #ff8c42;
  color: #ffffff;
  padding: 14px 20px;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.12);
}

header h1 {
  margin: 0;
  font-size: 1.5rem;
  letter-spacing: 1px;
}

main {
  padding: 16px;
  max-width: 1200px;
  margin: 0 auto;
}

/* 中間左右兩欄版面：左邊 H5P 是非題、右邊 p5.js 圓圈畫布 */
.workspace {
  display: grid;
  grid-template-columns: 1fr 1.15fr;
  gap: 16px;
  align-items: stretch;
}

#h5p-area,
#p5-area,
#record-area {
  background: #ffffff;
  border-radius: 16px;
  padding: 16px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06);
  border: 2px solid #ffe0b2;
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
  gap: 8px;
}

.panel-title {
  font-size: 1.15rem;
  font-weight: 700;
  color: #e65100;
  margin-bottom: 10px;
}

.panel-header .panel-title {
  margin-bottom: 0;
}

.count-badge {
  background: #e3f2fd;
  color: #1565c0;
  font-weight: 700;
  font-size: 1.05rem;
  padding: 6px 14px;
  border-radius: 999px;
}

#h5p-container {
  min-height: 220px;
}

.status-banner {
  margin-top: 12px;
  padding: 12px 14px;
  border-radius: 12px;
  background: #f1f8e9;
  color: #33691e;
  font-size: 1.05rem;
  font-weight: 700;
  text-align: center;
}

.status-banner.correct {
  background: #e8f5e9;
  color: #1b5e20;
  border: 2px solid #66bb6a;
}

.status-banner.wrong {
  background: #ffebee;
  color: #b71c1c;
  border: 2px solid #ef5350;
}

#canvas-holder {
  width: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  touch-action: manipulation;
}

#canvas-holder canvas {
  border-radius: 12px;
  border: 2px dashed #ffd180;
  max-width: 100%;
  height: auto !important;
  cursor: pointer;
}

/* 下方作答紀錄區 */
#record-area {
  margin-top: 18px;
}

.record-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.score-summary {
  font-size: 1.1rem;
  color: #37474f;
}

.score-summary strong {
  color: #e65100;
  font-size: 1.3rem;
}

.record-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.btn {
  border: none;
  border-radius: 10px;
  padding: 10px 16px;
  font-size: 1rem;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.1s ease, opacity 0.2s ease;
}

.btn:active {
  transform: scale(0.97);
}

.btn-export {
  background: #2e7d32;
  color: #ffffff;
}

.btn-export:hover {
  background: #1b5e20;
}

.btn-clear {
  background: #eceff1;
  color: #455a64;
}

.btn-clear:hover {
  background: #cfd8dc;
}

.table-wrap {
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.98rem;
}

th,
td {
  padding: 10px 12px;
  text-align: center;
  border-bottom: 1px solid #eeeeee;
}

th {
  background: #fff3e0;
  color: #e65100;
  font-weight: 700;
}

.tag-ok {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 999px;
  background: #e8f5e9;
  color: #2e7d32;
  font-weight: 700;
}

.tag-no {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 999px;
  background: #ffebee;
  color: #c62828;
  font-weight: 700;
}

.empty-row td {
  color: #90a4ae;
  padding: 18px;
}

.warn {
  color: #b00020;
  line-height: 1.6;
}

/* 手機與平板直向自適應 */
@media (max-width: 820px) {
  .workspace {
    grid-template-columns: 1fr;
  }

  header h1 {
    font-size: 1.3rem;
  }

  .btn {
    width: 100%;
  }

  .record-actions {
    width: 100%;
  }
}
```
:::
::::

![貼圖_1]()

---

## 詢問AI_2

> 求助（三句話問題描述）｜結果：成功｜2026/12/9 15:05:32

:::success
```tex!
我在做一個 p5.js 教學網頁，遇到問題：

1. 我做了什麼：目前沒有看到h5p產生的題目
2. 我預期看到：需要有h5p出題說:右邊有5個圓圈，對或錯的訊息
3. 實際看到：只有出現"點一點右邊的圓圈數數看，再選「是」或「否」喔！"文字訊息，目前有個錯誤訊息如下
bridge.js:115 更新 H5P 題目失敗： TypeError: Cannot read properties of undefined (reading 'H5P')
    at Object.renderH5PQuestion (bridge.js:92:33)
    at async Object.syncCircleQuestion (bridge.js:58:7)

請先用白話說明可能的原因，再告訴我要改哪裡；如果需要改程式，請給完整的檔案內容。
```
:::

## 詢問後_程式碼_2
::::spoiler 按下顯示_程式碼_2
:::info
**.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs**
```javascript=
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ALLOWED_ROUTER_TOOLS = new Set(["agent", "ask_user", "askuser", "sql", "task", "todo"]);
const ALLOWED_ROUTER_AGENTS = new Set([
  "assessment-coordinator",
  "planning-coordinator",
  "execution-coordinator",
]);
// BEGIN PLATFORM GUARD EXTENSION CONSTANTS (vscode)
// END PLATFORM GUARD EXTENSION CONSTANTS
const ASSESSMENT_COVERAGE = new Set(["issue-only", "full"]);
const ASSESSMENT_COVERAGE_SOURCES = new Set(["default", "explicit-user"]);
const TOOL_NAME_ALIASES = new Map([
  ["runsubagent", "agent"],
  ["manage_todo_list", "todo"],
  ["managetodolist", "todo"],
  ["askuserquestion", "ask_user"],
  ["vscode_askquestions", "ask_user"],
]);

function parseObject(value) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value;
  }
  if (typeof value !== "string") {
    return {};
  }
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function decision(permissionDecision, permissionDecisionReason = undefined, updatedInput = undefined) {
  const hookSpecificOutput = {
    hookEventName: "PreToolUse",
    permissionDecision,
  };
  if (permissionDecisionReason) {
    hookSpecificOutput.permissionDecisionReason = permissionDecisionReason;
  }
  if (updatedInput) {
    hookSpecificOutput.updatedInput = updatedInput;
  }
  return { hookSpecificOutput };
}

function nativePreToolUseResult(result) {
  const output = result?.hookSpecificOutput;
  if (!output) return {};
  if (output.permissionDecision === "deny") {
    return {
      permissionDecision: "deny",
      permissionDecisionReason: output.permissionDecisionReason,
    };
  }
  if (output.updatedInput) {
    return {
      permissionDecision: output.permissionDecision,
      modifiedArgs: output.updatedInput,
    };
  }
  return {};
}

function nativePostToolUseResult(result) {
  const additionalContext = result?.hookSpecificOutput?.additionalContext;
  return typeof additionalContext === "string" && additionalContext
    ? { additionalContext }
    : {};
}

// BEGIN PLATFORM GUARD EXTENSION OUTPUT (vscode)
// END PLATFORM GUARD EXTENSION OUTPUT

function normalizedAgentName(toolInput) {
  return String(
    toolInput.agent_type
      ?? toolInput.agentType
      ?? toolInput.subagent_type
      ?? toolInput.subagentType
      ?? toolInput.agent_name
      ?? toolInput.agentName
      ?? toolInput.agent
      ?? "",
  ).toLowerCase();
}

function normalizedToolName(value) {
  const name = String(value ?? "").toLowerCase();
  return TOOL_NAME_ALIASES.get(name) ?? name;
}

// BEGIN PLATFORM GUARD EXTENSION PROBE (vscode)
// END PLATFORM GUARD EXTENSION PROBE

function targets(agentName, suffix) {
  return agentName === suffix || agentName.endsWith(`:${suffix}`);
}

function targetsProductAgent(agentName, suffix) {
  return agentName === `github-copilot-modernization:${suffix}`;
}

// BEGIN PLATFORM GUARD EXTENSION APPROVAL (vscode)
// END PLATFORM GUARD EXTENSION APPROVAL

function transcriptEvents(input) {
  const suppliedPath = input.transcript_path ?? input.transcriptPath;
  const sessionId = String(input.session_id ?? input.sessionId ?? "");
  const transcriptPath = suppliedPath || (/^[a-zA-Z0-9-]+$/.test(sessionId)
    ? path.join(os.homedir(), ".copilot", "session-state", sessionId, "events.jsonl")
    : "");
  if (!transcriptPath) {
    return [];
  }
  try {
    return fs.readFileSync(transcriptPath, "utf8")
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

function assessmentPrompt(input) {
  const directPrompt = input.agent_prompt ?? input.agentPrompt ?? input.prompt;
  if (typeof directPrompt === "string" && directPrompt.trim()) {
    return directPrompt;
  }
  return String(
    transcriptEvents(input)
      .find((event) => event?.type === "user.message" && typeof event?.data?.content === "string")
      ?.data?.content ?? "",
  );
}

function assessmentConfig(prompt) {
  const text = String(prompt);
  const declarations = [...text.matchAll(/^(?:assessment-config|config):[^\r\n]*$/gmi)];
  if (declarations.length === 0) return { present: false, valid: true, value: {} };
  if (declarations.length !== 1) return { present: true, valid: false, value: {} };
  const match = declarations[0][0].match(/^(?:assessment-config|config):\s*(\{.*\})\s*$/i);
  if (!match) return { present: true, valid: false, value: {} };
  let value;
  try {
    value = JSON.parse(match[1]);
  } catch {
    return { present: true, valid: false, value: {} };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { present: true, valid: false, value: {} };
  }
  const coverage = value.analysisCoverage;
  return {
    present: true,
    valid: coverage === undefined || ASSESSMENT_COVERAGE.has(coverage),
    value,
  };
}

function commandText(toolInput) {
  for (const field of ["command", "script", "code"]) {
    if (typeof toolInput[field] === "string") {
      return toolInput[field];
    }
  }
  return "";
}

function assessmentCoverageArgument(command) {
  const containsCoverage = /(?:^|\s)--coverage(?:=|\s)/i.test(command);
  if (!containsCoverage) {
    return { valid: true, value: "issue-only" };
  }
  const matches = [...command.matchAll(
    /(?:^|\s)--coverage(?:=|\s+)(?:"([^"]+)"|'([^']+)'|([^\s;&|]+))/gi,
  )];
  if (matches.length !== 1) {
    return { valid: false, value: null };
  }
  const value = String(matches[0][1] ?? matches[0][2] ?? matches[0][3]).toLowerCase();
  return { valid: ASSESSMENT_COVERAGE.has(value), value };
}

function assessmentCoverageSourceArgument(command) {
  const matches = [...command.matchAll(
    /(?:^|\s)--coverage-source(?:=|\s+)(?:"([^"]+)"|'([^']+)'|([^\s;&|]+))/gi,
  )];
  if (matches.length !== 1) {
    return { valid: false, value: null };
  }
  const value = String(matches[0][1] ?? matches[0][2] ?? matches[0][3]).toLowerCase();
  return { valid: ASSESSMENT_COVERAGE_SOURCES.has(value), value };
}

// BEGIN PLATFORM GUARD EXTENSION FALLBACK (vscode)
// END PLATFORM GUARD EXTENSION FALLBACK

function serializedToolInput(toolInput) {
  try {
    return JSON.stringify(toolInput)
      .replaceAll("\\\\", "\\")
      .replaceAll("/", "\\")
      .toLowerCase();
  } catch {
    return "";
  }
}

function evaluateProductBoundary(toolName, toolInput) {
  if (toolName.includes("appmod-run-assessment-action")
    || toolName.includes("appmod-run-assessment-report")) {
    return decision(
      "deny",
      "Assessment MCP tools are forbidden. Use the native Assessment workflow through the required coordinator.",
    );
  }

  // BEGIN PLATFORM GUARD EXTENSION PRODUCT BOUNDARY (vscode)
// END PLATFORM GUARD EXTENSION PRODUCT BOUNDARY
  return null;
}

// BEGIN PLATFORM GUARD EXTENSION SCOPED GUARDS (vscode)
// END PLATFORM GUARD EXTENSION SCOPED GUARDS

function evaluateAssessmentTool(input, toolName, toolInput) {
  if (toolName !== "agent" && toolName !== "task") {
    const terminalTool = ["powershell", "bash", "execute", "runinterminal"].includes(toolName);
    const command = commandText(toolInput);
    const prompt = assessmentPrompt(input);
    let skipCoverageValidation = false;
    // BEGIN PLATFORM GUARD EXTENSION ASSESSMENT (vscode)
// END PLATFORM GUARD EXTENSION ASSESSMENT
    if (terminalTool
      && /batch-attempt\.mjs(?:['"])?\s+(?:commit|session-[a-z-]+)(?:\s|$)/i.test(command)) {
      return decision(
        "deny",
        "Assessment workers must publish their outcome and cannot commit workflow state or use lease-session commands.",
      );
    }
    if (terminalTool
      && /(?:^|\s)prepare-run(?:\s|$)/i.test(command)
      && !skipCoverageValidation) {
      const config = assessmentConfig(prompt);
      const requested = assessmentCoverageArgument(command);
      const requestedSource = assessmentCoverageSourceArgument(command);
      if (!config.valid) {
        return decision(
          "deny",
          "Assessment config must be one single-line JSON object with analysisCoverage set only to issue-only or full.",
        );
      }
      if (!requested.valid) {
        return decision(
          "deny",
          "prepare-run must use one literal --coverage value: issue-only or full.",
        );
      }
      if (!requestedSource.valid) {
        return decision(
          "deny",
          "Single prepare-run must use one literal --coverage-source value: default or explicit-user.",
        );
      }
      const expected = config.value.analysisCoverage ?? "issue-only";
      const expectedSource = Object.hasOwn(config.value, "analysisCoverage")
        ? "explicit-user"
        : "default";
      if (requested.value !== expected) {
        return decision(
          "deny",
          `Assessment coverage must match the explicit assessment-config handoff; expected ${expected}.`,
        );
      }
      if (requestedSource.value !== expectedSource) {
        return decision(
          "deny",
          `Assessment coverage source must match the explicit assessment-config handoff; expected ${expectedSource}.`,
        );
      }
    }
    return decision("allow");
  }
  return decision(
    "deny",
    "the Assessment phase agent has no subagent capability and must execute catalog skills itself.",
  );
}

export function evaluateModernizeTool(payload, { scope = "inline" } = {}) {
  const input = parseObject(payload);
  const nativeToolCall = Array.isArray(input.toolCalls) && input.toolCalls.length === 1
    ? parseObject(input.toolCalls[0])
    : {};
  const toolName = normalizedToolName(
    input.tool_name ?? input.toolName ?? input.name ?? nativeToolCall.name ?? "",
  );
  if (!toolName) {
    return decision("allow");
  }

  const toolInput = parseObject(
    input.tool_input
      ?? input.toolInput
      ?? input.toolArgs
      ?? input.input
      ?? input.arguments
      ?? input.args
      ?? nativeToolCall.args,
  );
  const productBoundary = evaluateProductBoundary(toolName, toolInput);
  if (productBoundary) {
    return productBoundary;
  }

  // BEGIN PLATFORM GUARD EXTENSION SCOPES (vscode)
// END PLATFORM GUARD EXTENSION SCOPES
  if (scope === "assessment") {
    return evaluateAssessmentTool(input, toolName, toolInput);
  }

  if (scope === "inline" && !ALLOWED_ROUTER_TOOLS.has(toolName)) {
    return decision(
      "deny",
      "modernize is a router and cannot read, write, search, browse, or execute commands directly; delegate to the required coordinator.",
    );
  }

  // BEGIN PLATFORM GUARD EXTENSION QUESTION (vscode)
// END PLATFORM GUARD EXTENSION QUESTION

  if (toolName !== "agent" && toolName !== "task") {
    return decision("allow");
  }

  const agentName = normalizedAgentName(toolInput);
  let prompt = String(toolInput.prompt ?? toolInput.task ?? toolInput.description ?? "");
  let updatedInput;

  if (scope === "inline"
    && ![...ALLOWED_ROUTER_AGENTS].some((allowedAgent) => targets(agentName, allowedAgent))) {
    return decision(
      "deny",
      "modernize can delegate only to phase coordinators; execution workers must be invoked by execution-coordinator.",
    );
  }

  if (scope === "inline" && targets(agentName, "assessment-coordinator")) {
    const config = assessmentConfig(prompt);
    if (!config.valid) {
      return decision(
        "deny",
        "assessment-coordinator requires exactly one single-line JSON config object; analysisCoverage may be only issue-only or full.",
      );
    }
    if (!config.present) {
      prompt = `${prompt.trimEnd()}\nconfig: {}`;
      updatedInput = { ...toolInput, prompt };
    }
  }

  // BEGIN PLATFORM GUARD EXTENSION DELEGATION (vscode)
// END PLATFORM GUARD EXTENSION DELEGATION

  return decision("allow", undefined, updatedInput);
}

export function evaluateCliGlobalTool(payload) {
  const input = parseObject(payload);
  const toolName = normalizedToolName(input.toolName ?? input.tool_name ?? input.name ?? "");
  const toolInput = parseObject(
    input.toolArgs
      ?? input.tool_input
      ?? input.toolInput
      ?? input.input
      ?? input.arguments
      ?? input.args,
  );
  if (toolName !== "agent" && toolName !== "task") {
    return {};
  }

  const agentName = normalizedAgentName(toolInput);
  const prompt = String(toolInput.prompt ?? toolInput.task ?? toolInput.description ?? "");

  // BEGIN PLATFORM GUARD EXTENSION CLI GLOBAL (vscode)
// END PLATFORM GUARD EXTENSION CLI GLOBAL

  if (!targetsProductAgent(agentName, "assessment-coordinator")) {
    return {};
  }

  const config = assessmentConfig(prompt);
  if (!config.valid) {
    return nativePreToolUseResult(decision(
      "deny",
      "assessment-coordinator requires exactly one single-line JSON config object; analysisCoverage may be only issue-only or full.",
    ));
  }
  if (!config.present) {
    return nativePreToolUseResult(decision(
      "allow",
      undefined,
      { ...toolInput, prompt: `${prompt.trimEnd()}\nconfig: {}` },
    ));
  }
  return {};
}

export function evaluateModernizePostTool(payload) {
  // BEGIN PLATFORM GUARD EXTENSION POST TOOL (vscode)
// END PLATFORM GUARD EXTENSION POST TOOL
  return {};
}

export function evaluateCliGlobalPostTool(payload) {
  return nativePostToolUseResult(evaluateModernizePostTool(payload));
}

function run() {
  let payload;
  try {
    payload = JSON.parse(fs.readFileSync(0, "utf8"));
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      throw new Error("hook input must be a JSON object");
    }
  } catch (error) {
    process.stderr.write(`Invalid modernization hook input: ${error.message}\n`);
    if (!process.argv.includes("--post")) {
      const denied = decision("deny", "Invalid modernization hook input; tool use cannot be validated.");
      process.stdout.write(`${JSON.stringify({
        ...denied,
        ...nativePreToolUseResult(denied),
      })}\n`);
      process.exitCode = 1;
    } else {
      process.stdout.write("{}\n");
    }
    return;
  }
  const cliGlobal = process.argv.includes("--cli-global");
  if (process.argv.includes("--post")) {
    const result = cliGlobal
      ? evaluateCliGlobalPostTool(payload)
      : evaluateModernizePostTool(payload);
    process.stdout.write(`${JSON.stringify(result)}\n`);
    return;
  }
  if (cliGlobal) {
    process.stdout.write(`${JSON.stringify(evaluateCliGlobalTool(payload))}\n`);
    return;
  }
  let scope = process.argv.includes("--assessment") ? "assessment" : "inline";
  if (process.argv.includes("--executor")) {
    scope = "executor";
  }
  // BEGIN PLATFORM GUARD EXTENSION RUN SCOPE (vscode)
// END PLATFORM GUARD EXTENSION RUN SCOPE
  const result = evaluateModernizeTool(payload, { scope });
  process.stdout.write(`${JSON.stringify({ ...result, ...nativePreToolUseResult(result) })}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run();
}
```
:::
:::info
**bridge.js**
```javascript=
// bridge.js：負責 p5.js 與 H5P 是非題之間的資訊互通、紀錄答題與自動換題
(function () {
  const STORAGE_KEY = 'kindergarten_circle_records_v1';

  const Bridge = {
    currentQuestionText: '',
    currentCorrectAnswer: 'true',
    actualCircleCount: 0,
    shownCircleCount: 0,
    isQuestionLocked: false,
    isListenerAttached: false,
    baseContentJson: null,
    nextTimer: null,
    records: [],

    // 初始化：讀取舊紀錄並綁定按鈕
    init() {
      this.loadRecords();
      this.renderRecords();

      const btnExport = document.getElementById('btn-export-csv');
      const btnClear = document.getElementById('btn-clear-records');

      if (btnExport) {
        btnExport.addEventListener('click', () => this.exportCSV());
      }
      if (btnClear) {
        btnClear.addEventListener('click', () => this.clearRecords());
      }
    },

    // 接收 p5.js 產生的圓圈數量，並出題傳送給 H5P 是非題
    async syncCircleQuestion(actualCount) {
      if (this.nextTimer) {
        clearTimeout(this.nextTimer);
        this.nextTimer = null;
      }

      this.actualCircleCount = actualCount;
      this.isQuestionLocked = false;

      // 50% 機率出正確數量（是），50% 機率出相差 1 個的數量（否）
      const isMatch = Math.random() < 0.5;
      let shownCount = actualCount;
      if (!isMatch) {
        const delta = Math.random() < 0.5 ? -1 : 1;
        shownCount = actualCount + delta;
        if (shownCount < 1) shownCount = actualCount + 1;
      }

      this.shownCircleCount = shownCount;
      this.currentCorrectAnswer = isMatch ? 'true' : 'false';
      this.currentQuestionText = `右邊有 ${shownCount} 個圓圈。`;

      this.updateBanner('點一點右邊的圓圈數數看，再選「是」或「否」喔！', '');

      await this.renderH5PQuestion(this.currentQuestionText, this.currentCorrectAnswer);
    },

    // 將新題目與正確答案寫入 H5P 是非題並重新渲染
    async renderH5PQuestion(questionText, correctStr) {
      try {
        const container = window.h5pReady
          ? await window.h5pReady
          : document.getElementById('h5p-container');
        if (!container) {
          throw new Error('H5P 尚未載入，請確認播放器與題目檔案路徑。');
        }

        await this.waitForH5P(container);

        // 讀取一次原始 content.json 當作模板
        if (!this.baseContentJson) {
          const res = await fetch(H5P_PATH + '/content/content.json');
          if (!res.ok) {
            throw new Error(`讀取 H5P 題目失敗（HTTP ${res.status}）。`);
          }
          this.baseContentJson = await res.json();
        }

        const contentObj = JSON.parse(JSON.stringify(this.baseContentJson));
        contentObj.question = `<p style="font-size:1.35em;font-weight:bold;">${questionText}</p>`;
        contentObj.correct = correctStr; // 必須為字串 "true" 或 "false"
        contentObj.behaviour = Object.assign({}, contentObj.behaviour, {
          autoCheck: true,
          enableRetry: false,
          enableSolutionsButton: true
        });

        const newJsonStr = JSON.stringify(contentObj);
        const rootEl = container.querySelector('.h5p-content');
        const integration = window.H5PIntegration;
        const contentId = rootEl && rootEl.getAttribute('data-content-id');
        const contentKey = contentId && `cid-${contentId}`;
        const content = integration && integration.contents && integration.contents[contentKey];
        if (!rootEl || !content) {
          throw new Error('找不到 H5P 題目資料，無法更新題目。');
        }
        content.jsonContent = newJsonStr;

        // H5P 會略過已初始化的根節點；清除內容與標記後才能建立新題目。
        rootEl.innerHTML = '';
        rootEl.classList.remove('h5p-initialized');
        window.H5P.instances = [];
        window.H5P.init(document.body);

        // 調整題目區高度避免按鈕被切掉
        setTimeout(() => {
          const h = container.scrollHeight;
          if (h > 100) container.style.minHeight = (h + 16) + 'px';
        }, 100);

        this.attachXAPIListener();
      } catch (err) {
        console.error('更新 H5P 題目失敗：', err);
        this.updateBanner('H5P 題目載入失敗，請確認頁面載入與檔案路徑。', 'wrong');
      }
    },

    // 等待 H5P div 嵌入模式所需的全域物件與題目根節點準備完成
    waitForH5P(container) {
      return new Promise((resolve, reject) => {
        const deadline = Date.now() + 10000;
        const check = () => {
          if (
            window.H5P &&
            window.H5P.externalDispatcher &&
            window.H5P.init &&
            container.querySelector('.h5p-content')
          ) {
            resolve();
          } else if (Date.now() >= deadline) {
            reject(new Error('等待 H5P 初始化逾時，請確認 H5P 播放器是否成功載入。'));
          } else {
            setTimeout(check, 50);
          }
        };
        check();
      });
    },

    // 監聽 H5P 的 xAPI 作答事件（只綁定一次，避免換題後重複觸發）
    attachXAPIListener() {
      if (this.isListenerAttached) return;
      if (!window.H5P || !window.H5P.externalDispatcher) return;

      this.isListenerAttached = true;

      window.H5P.externalDispatcher.on('xAPI', (event) => {
        const statement = event && event.data && event.data.statement;
        if (!statement || !statement.verb || !statement.verb.id) return;

        // 偵測到小朋友按下選項完成作答（answered）
        if (statement.verb.id.endsWith('/answered')) {
          if (this.isQuestionLocked) return;
          this.isQuestionLocked = true;

          const result = statement.result || {};
          const isCorrect = Boolean(result.success);
          const answerLabel = this.currentCorrectAnswer === 'true' ? '是（O）' : '否（X）';

          // 若小朋友還沒點完所有圓圈，自動幫所有圓圈標上數字方便對照
          if (typeof window.revealAllCircleNumbers === 'function') {
            window.revealAllCircleNumbers(isCorrect);
          }

          // 顯示對錯與正確答案，並提示 2 秒後換下一題
          if (isCorrect) {
            this.updateBanner(
              `答對了！好棒喔！正確答案是「${answerLabel}」（右邊共有 ${this.actualCircleCount} 個圓圈），2 秒後換下一題…`,
              'correct'
            );
          } else {
            this.updateBanner(
              `答錯囉！沒關係，正確答案是「${answerLabel}」（右邊共有 ${this.actualCircleCount} 個圓圈），2 秒後換下一題…`,
              'wrong'
            );
          }

          // 寫入答題紀錄
          this.addRecord({
            question: this.currentQuestionText,
            actualCount: this.actualCircleCount,
            isCorrect: isCorrect,
            answeredAt: this.formatNow()
          });

          // 2 秒後自動換下一題
          this.nextTimer = setTimeout(() => {
            if (typeof window.generateNextRound === 'function') {
              window.generateNextRound();
            }
          }, 2000);
        }
      });
    },

    updateBanner(text, stateClass) {
      const banner = document.getElementById('status-banner');
      if (!banner) return;
      banner.textContent = text;
      banner.className = 'status-banner' + (stateClass ? ' ' + stateClass : '');
    },

    formatNow() {
      const d = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    },

    addRecord(item) {
      this.records.push(item);
      this.saveRecords();
      this.renderRecords();
    },

    saveRecords() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.records));
      } catch (e) {}
    },

    loadRecords() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        this.records = raw ? JSON.parse(raw) : [];
      } catch (e) {
        this.records = [];
      }
    },

    renderRecords() {
      const tbody = document.getElementById('record-tbody');
      const correctEl = document.getElementById('correct-count');
      const totalEl = document.getElementById('total-count');

      const total = this.records.length;
      const correct = this.records.filter((r) => r.isCorrect).length;

      if (correctEl) correctEl.textContent = correct;
      if (totalEl) totalEl.textContent = total;

      if (!tbody) return;
      if (total === 0) {
        tbody.innerHTML = '<tr class="empty-row"><td colspan="5">目前還沒有答題紀錄，快來玩玩看吧！</td></tr>';
        return;
      }

      tbody.innerHTML = this.records
        .map((r, idx) => {
          const badge = r.isCorrect
            ? '<span class="tag-ok">答對</span>'
            : '<span class="tag-no">答錯</span>';
          return `
            <tr>
              <td>第 ${idx + 1} 題</td>
              <td>${r.question}</td>
              <td>${r.actualCount} 個</td>
              <td>${badge}</td>
              <td>${r.answeredAt}</td>
            </tr>
          `;
        })
        .join('');
    },

    // 匯出 CSV 答題紀錄（含 BOM，Excel 開啟不亂碼）
    exportCSV() {
      if (this.records.length === 0) {
        alert('目前還沒有任何答題紀錄可以匯出喔！');
        return;
      }

      const headers = ['題號', '題目內容', '實際圓圈數', '是否答對', '答題時間'];
      const rows = this.records.map((r, idx) => [
        `第${idx + 1}題`,
        `"${r.question.replace(/"/g, '""')}"`,
        r.actualCount,
        r.isCorrect ? '答對' : '答錯',
        `"${r.answeredAt}"`
      ]);

      const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = url;
      link.download = `幼稚園數數樂園_答題紀錄_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    },

    // 清空答題紀錄
    clearRecords() {
      if (this.records.length === 0) return;
      if (confirm('確定要清空所有答題紀錄嗎？')) {
        this.records = [];
        this.saveRecords();
        this.renderRecords();
      }
    }
  };

  window.GameBridge = Bridge;
  document.addEventListener('DOMContentLoaded', () => Bridge.init());
})();
```
:::
:::info
**index.html**
```html=
<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<title>幼稚園數數樂園</title>
<link rel="stylesheet" href="style.css">
</head>
<body>
<header>
  <h1>幼稚園數數樂園</h1>
</header>

<main id="app">
  <div class="workspace">
    <!-- 中間左方：H5P 是非題 -->
    <section id="h5p-area" aria-label="是非題作答區">
      <div class="panel-title">請回答是非題</div>
      <div id="h5p-container"></div>
      <div id="status-banner" class="status-banner" aria-live="polite">點一點右邊的圓圈數數看，再選「是」或「否」喔！</div>
    </section>

    <!-- 中間右方：p5.js 數圓圈畫布 -->
    <section id="p5-area" aria-label="數圓圈遊戲區">
      <div class="panel-header">
        <span class="panel-title">點點圓圈來數數</span>
        <span id="count-badge" class="count-badge">已數：0 個</span>
      </div>
      <div id="canvas-holder"></div>
    </section>
  </div>

  <!-- 下方：答題紀錄與匯出/清空按鈕 -->
  <section id="record-area" aria-label="答題紀錄區">
    <div class="record-header">
      <div class="score-summary">
        答對題數：<strong id="correct-count">0</strong> 題 ／ 已作答：<strong id="total-count">0</strong> 題
      </div>
      <div class="record-actions">
        <button type="button" id="btn-export-csv" class="btn btn-export">匯出 CSV 答題紀錄</button>
        <button type="button" id="btn-clear-records" class="btn btn-clear">清空答題紀錄</button>
      </div>
    </div>

    <div class="table-wrap">
      <table id="record-table">
        <thead>
          <tr>
            <th>題號</th>
            <th>題目內容</th>
            <th>實際圓圈數</th>
            <th>結果</th>
            <th>答題時間</th>
          </tr>
        </thead>
        <tbody id="record-tbody">
          <tr class="empty-row">
            <td colspan="5">目前還沒有答題紀錄，快來玩玩看吧！</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</main>

<script src="lib/p5.min.js"></script>
<script src="h5p-player/main.bundle.js"></script>
<script>
// 載入 H5P，使用內容支援的 div 嵌入模式，並檢查路徑與 Live Server
const H5P_PATH = 'h5p/count-tf';
window.h5pReady = (async () => {
  const el = document.getElementById('h5p-container');
  try {
    if (window.location.protocol === 'file:') {
      el.innerHTML = '<p class="warn">請用 VS Code 的「Open with Live Server」開啟網頁，不能直接點兩下開檔喔！</p>';
      return null;
    }

    const H5PConstructor = window.H5PStandalone && (window.H5PStandalone.H5P || window.H5PStandalone);
    if (typeof H5PConstructor !== 'function') {
      el.innerHTML = '<p class="warn">找不到 h5p-player/main.bundle.js：請確認 index.html 與 h5p、h5p-player、lib 資料夾放在同一層！</p>';
      return null;
    }

    const ok = await fetch(H5P_PATH + '/h5p.json').then(r => r.ok).catch(() => false);
    if (!ok) {
      el.innerHTML = '<p class="warn">找不到 ' + H5P_PATH + '/h5p.json：請確認老師的 H5P 內容已放進 h5p 資料夾。</p>';
      return null;
    }

    await new H5PConstructor(el, {
      h5pJsonPath: H5P_PATH,
      embedType: 'div',
      frameJs: 'h5p-player/frame.bundle.js',
      frameCss: 'h5p-player/styles/h5p.css'
    });

    return el;
  } catch (e) {
    el.innerHTML = '<p class="warn">H5P 載入失敗：' + e.message + '</p>';
    return null;
  }
})();
</script>
<script src="bridge.js"></script>
<script src="sketch.js"></script>
</body>
</html>
```
:::
::::

![貼圖_2]()

---


## 作業檢核清單

> 完成 2 / 11 項（打包時間：2026/12/9 15:15:00）

- [x] 學習1：p5.js 畫圓，H5P 是非題出現：已詢問 AI 並記錄結果（1 次，1 次成功）
- [ ] 學習2：p5.js 出題，交給 H5P：已詢問 AI 並記錄結果（還沒有紀錄）
- [ ] 學習3：答題回饋與 p5.js 控制 H5P：已詢問 AI 並記錄結果（還沒有紀錄）
- [ ] 學習4：重新整理後還原作答：已詢問 AI 並記錄結果（還沒有紀錄）
- [x] 驗收條件全部通過（5 / 5）
- [ ] 筆記有網頁截圖（0 張）
- [ ] 反思三題都寫了（0 / 3）
- [ ] correct 寫成字串 "true"/"false"　*自行勾選*
- [ ] 按「下一題」會出現新的圓與新題目　*自行勾選*
- [ ] 重新整理可還原　*自行勾選*
- [ ] 作答紀錄可匯出　*自行勾選*
