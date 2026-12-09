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