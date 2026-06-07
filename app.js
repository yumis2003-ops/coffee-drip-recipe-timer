// DripTimer Pro - Professional Coffee Brewing Timer Logic

// --- 抽出レシピのデフォルトプリセットデータ ---
const PRESETS = [
  {
    id: "standard",
    name: "標準ドリップ (中煎り/バランス)",
    beans: 15.0,
    temp: 92,
    ratio: 15.0,
    steps: [
      { name: "蒸らし (Bloom)", time: 30, pour: 45 },
      { name: "第1注水 (甘みと酸味)", time: 30, pour: 105 },
      { name: "第2注水 (ボディ感)", time: 30, pour: 165 },
      { name: "第3注水 (濃度の調整)", time: 30, pour: 225 },
      { name: "落ちきり待ち (Drip out)", time: 40, pour: 225 }
    ]
  },
  {
    id: "light-aroma",
    name: "マイルド・アロマ (浅煎り/クリア)",
    beans: 15.0,
    temp: 93,
    ratio: 16.0,
    steps: [
      { name: "じっくり蒸らし", time: 40, pour: 40 },
      { name: "第1注水 (クリアな酸味)", time: 40, pour: 120 },
      { name: "第2注水 (甘みの引き出し)", time: 45, pour: 240 },
      { name: "落ちきり待ち (Drip out)", time: 45, pour: 240 }
    ]
  },
  {
    id: "strong-body",
    name: "濃厚・フルボディ (深煎り/コク)",
    beans: 16.0,
    temp: 88,
    ratio: 13.0,
    steps: [
      { name: "短い蒸らし", time: 30, pour: 40 },
      { name: "第1注入", time: 25, pour: 80 },
      { name: "第2注入", time: 25, pour: 120 },
      { name: "第3注入", time: 25, pour: 160 },
      { name: "第4注入", time: 25, pour: 208 },
      { name: "落ちきり待ち (Drip out)", time: 50, pour: 208 }
    ]
  },
  {
    id: "iced-drip",
    name: "急冷式アイスコーヒー",
    beans: 20.0,
    temp: 92,
    ratio: 8.0, // 氷を含まないお湯の量。比率は小さめ。
    steps: [
      { name: "しっかり蒸らし (Bloom)", time: 40, pour: 40 },
      { name: "第1注水 (濃厚抽出)", time: 35, pour: 100 },
      { name: "第2注水 (余韻の最大化)", time: 35, pour: 160 },
      { name: "落ちきり待ち (急冷準備)", time: 45, pour: 160 }
    ]
  }
];

// --- グローバル状態管理 ---
let state = {
  beans: 15.0,
  temp: 92,
  ratio: 15.0,
  waterTotal: 225,
  steps: JSON.parse(JSON.stringify(PRESETS[0].steps)), // ディープコピー
  currentStepIndex: -1, // -1: 待機中
  currentStepTime: 0,
  totalTime: 0,
  timerInterval: null,
  isPaused: false,
  isPlaying: false,
  audioContext: null,
  audioEnabled: false,
  settings: {
    voiceGuide: true,
    beep: true,
    alertEnd: true,
    wakeLock: true
  },
  wakeLockSentinel: null
};

// --- DOM 要素 ---
const elements = {
  beansInput: document.getElementById("input-beans"),
  tempInput: document.getElementById("input-temp"),
  ratioInput: document.getElementById("input-ratio"),
  waterTotalInput: document.getElementById("input-water-total"),
  presetsContainer: document.getElementById("presets-container"),
  stepConfigList: document.getElementById("step-config-list"),
  btnAddStep: document.getElementById("btn-add-step"),
  btnResetSteps: document.getElementById("btn-reset-steps"),
  savedRecipesList: document.getElementById("saved-recipes-list"),
  inputRecipeName: document.getElementById("input-recipe-name"),
  btnSaveRecipe: document.getElementById("btn-save-recipe"),
  
  audioInitBanner: document.getElementById("audio-init-banner"),
  btnInitAudio: document.getElementById("btn-init-audio"),
  
  displayStepName: document.getElementById("display-step-name"),
  displayStepTime: document.getElementById("display-step-time"),
  displayTotalTime: document.getElementById("display-total-time"),
  displayStepIndex: document.getElementById("display-step-index"),
  
  btnTimerPrev: document.getElementById("btn-timer-prev"),
  btnTimerStart: document.getElementById("btn-timer-start"),
  btnTimerReset: document.getElementById("btn-timer-reset"),
  btnTimerNext: document.getElementById("btn-timer-next"),
  timerStartIcon: document.getElementById("timer-start-icon"),
  timerStartText: document.getElementById("timer-start-text"),
  
  hudBeans: document.getElementById("hud-beans"),
  hudTemp: document.getElementById("hud-temp"),
  hudRatio: document.getElementById("hud-ratio"),
  hudWaterTotal: document.getElementById("hud-water-total"),
  
  instructionNextPreview: document.getElementById("instruction-next-preview"),
  displayCurrentPour: document.getElementById("display-current-pour"),
  displayTargetPour: document.getElementById("display-target-pour"),
  displayStepPourDelta: document.getElementById("display-step-pour-delta"),
  pourProgressFill: document.getElementById("pour-progress-fill"),
  
  canvas: document.getElementById("drip-graph-canvas"),
  timerStepsList: document.getElementById("timer-steps-list"),
  
  settingsOverlay: document.getElementById("settings-overlay"),
  settingsModal: document.getElementById("settings-modal"),
  btnOpenSettings: document.getElementById("btn-open-settings"),
  btnCloseSettings: document.getElementById("btn-close-settings"),
  btnSaveSettings: document.getElementById("btn-save-settings"),
  
  switchVoiceGuide: document.getElementById("settings-voice-guide"),
  switchBeep: document.getElementById("settings-beep"),
  switchAlertEnd: document.getElementById("settings-alert-end"),
  switchWakeLock: document.getElementById("settings-wake-lock"),
  
  btnFrapHelp: document.getElementById("btn-frap-help")
};

// --- 初期化処理 ---
document.addEventListener("DOMContentLoaded", () => {
  loadSettings();
  initPresetChips();
  loadSavedRecipes();
  applyPreset(PRESETS[0]);
  setupEventListeners();
  drawGraph();
});

// --- イベントリスナー設定 ---
function setupEventListeners() {
  // レシピ基本情報の入力変更
  elements.beansInput.addEventListener("input", handleBeansChange);
  elements.ratioInput.addEventListener("input", handleRatioChange);
  elements.tempInput.addEventListener("input", handleTempChange);
  
  // ステップ設定変更時の再計算
  elements.btnAddStep.addEventListener("click", addNewStep);
  elements.btnResetSteps.addEventListener("click", () => {
    // 現在選択されているプリセットを再適用
    const activePresetChip = elements.presetsContainer.querySelector(".preset-chip.active");
    const presetId = activePresetChip ? activePresetChip.dataset.id : "standard";
    const preset = PRESETS.find(p => p.id === presetId) || PRESETS[0];
    applyPreset(preset);
  });
  
  // レシピ保存
  elements.btnSaveRecipe.addEventListener("click", saveCustomRecipe);
  
  // オーディオ初期化
  elements.btnInitAudio.addEventListener("click", initAudioContext);
  
  // タイマー操作
  elements.btnTimerStart.addEventListener("click", toggleTimer);
  elements.btnTimerReset.addEventListener("click", resetTimer);
  elements.btnTimerPrev.addEventListener("click", prevStep);
  elements.btnTimerNext.addEventListener("click", nextStep);
  
  // 設定モーダル
  elements.btnOpenSettings.addEventListener("click", openSettingsModal);
  elements.btnCloseSettings.addEventListener("click", closeSettingsModal);
  elements.btnSaveSettings.addEventListener("click", saveSettings);
  elements.settingsOverlay.addEventListener("click", (e) => {
    if (e.target === elements.settingsOverlay) closeSettingsModal();
  });
  
  // フローティングヘルプ
  elements.btnFrapHelp.addEventListener("click", showHelpModal);
}

// --- オーディオシステム (Web Audio API & SpeechSynthesis) ---
function initAudioContext() {
  if (state.audioEnabled) return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    state.audioContext = new AudioContextClass();
    state.audioEnabled = true;
    elements.audioInitBanner.style.display = "none";
    // テスト用の小さな音
    playBeep(440, 0.05);
  } catch (e) {
    console.error("AudioContextの初期化に失敗しました:", e);
  }
}

function playBeep(frequency, duration) {
  if (!state.audioEnabled || !state.settings.beep || !state.audioContext) return;
  
  // 音声一時停止からの再開対応
  if (state.audioContext.state === "suspended") {
    state.audioContext.resume();
  }

  const osc = state.audioContext.createOscillator();
  const gain = state.audioContext.createGain();
  
  osc.type = "sine";
  osc.frequency.setValueAtTime(frequency, state.audioContext.currentTime);
  
  gain.gain.setValueAtTime(0.1, state.audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, state.audioContext.currentTime + duration);
  
  osc.connect(gain);
  gain.connect(state.audioContext.destination);
  
  osc.start();
  osc.stop(state.audioContext.currentTime + duration);
}

// 日本語による音声ガイド
function speakText(text) {
  if (!state.settings.voiceGuide) return;
  
  // 再生中の音声をキャンセル
  window.speechSynthesis.cancel();
  
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "ja-JP";
  utterance.rate = 1.1; // 少し早口で聞き取りやすく
  utterance.pitch = 1.0;
  
  window.speechSynthesis.speak(utterance);
}

// --- レシピ計算・変更ハンドラー ---
function handleBeansChange() {
  const beans = parseFloat(elements.beansInput.value);
  if (isNaN(beans) || beans <= 0) return;
  
  state.beans = beans;
  updateWaterTotal();
  updateStepsWaterByRatio();
  syncHUD();
  renderStepConfigList();
  renderTimerStepsList();
  drawGraph();
}

function handleRatioChange() {
  const ratio = parseFloat(elements.ratioInput.value);
  if (isNaN(ratio) || ratio <= 0) return;
  
  state.ratio = ratio;
  updateWaterTotal();
  updateStepsWaterByRatio();
  syncHUD();
  renderStepConfigList();
  renderTimerStepsList();
  drawGraph();
}

function handleTempChange() {
  const temp = parseInt(elements.tempInput.value);
  if (isNaN(temp) || temp <= 0) return;
  state.temp = temp;
  syncHUD();
}

function updateWaterTotal() {
  state.waterTotal = Math.round(state.beans * state.ratio);
  elements.waterTotalInput.value = state.waterTotal;
}

// 豆の量や比率が変わったときに、ステップの湯量を連動してスケールする
function updateStepsWaterByRatio() {
  // 基準プリセットがある場合はその比率でスケーリング
  // 単純に最後のステップが総量になるようにして、途中は比率に応じて再計算
  const oldTotal = state.steps[state.steps.length - 1].pour;
  if (oldTotal === 0) return;
  
  const factor = state.waterTotal / oldTotal;
  state.steps.forEach((step, idx) => {
    if (idx === state.steps.length - 1) {
      step.pour = state.waterTotal;
    } else {
      step.pour = Math.round(step.pour * factor);
    }
  });
}

function syncHUD() {
  elements.hudBeans.textContent = state.beans.toFixed(1);
  elements.hudTemp.textContent = state.temp;
  elements.hudRatio.textContent = state.ratio.toFixed(1);
  elements.hudWaterTotal.textContent = state.waterTotal;
}

// --- プリセット管理 ---
function initPresetChips() {
  elements.presetsContainer.innerHTML = "";
  PRESETS.forEach((preset, index) => {
    const chip = document.createElement("div");
    chip.className = "preset-chip" + (index === 0 ? " active" : "");
    chip.dataset.id = preset.id;
    chip.textContent = preset.name.split(" (")[0]; // 表示名はシンプルに
    chip.addEventListener("click", () => {
      // アクティブ表示の変更
      elements.presetsContainer.querySelectorAll(".preset-chip").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      applyPreset(preset);
    });
    elements.presetsContainer.appendChild(chip);
  });
}

function applyPreset(preset) {
  state.beans = preset.beans;
  state.temp = preset.temp;
  state.ratio = preset.ratio;
  state.steps = JSON.parse(JSON.stringify(preset.steps));
  
  elements.beansInput.value = state.beans;
  elements.tempInput.value = state.temp;
  elements.ratioInput.value = state.ratio;
  
  updateWaterTotal();
  syncHUD();
  renderStepConfigList();
  renderTimerStepsList();
  resetTimer();
  drawGraph();
}

// --- ステップ編集 UI 描画 & 制御 ---
let draggedIndex = null; // ドラッグ中のインデックス

function renderStepConfigList() {
  elements.stepConfigList.innerHTML = "";
  
  state.steps.forEach((step, index) => {
    const item = document.createElement("div");
    item.className = "step-item";
    item.draggable = true;
    item.dataset.index = index;
    
    // ドラッグ＆ドロップイベント
    item.addEventListener("dragstart", (e) => {
      draggedIndex = index;
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", index);
      item.style.opacity = "0.5";
    });

    item.addEventListener("dragend", () => {
      item.style.opacity = "1";
      draggedIndex = null;
      // 全体のスタイルリセット
      elements.stepConfigList.querySelectorAll(".step-item").forEach(el => {
        el.style.borderTop = "";
        el.style.borderBottom = "";
      });
    });

    item.addEventListener("dragover", (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      
      if (draggedIndex === null || draggedIndex === index) return;
      
      // 視覚的インジケーター（ドラッグ位置に応じて上か下に線を引く）
      const rect = item.getBoundingClientRect();
      const next = (e.clientY - rect.top) / (rect.bottom - rect.top) > 0.5;
      
      elements.stepConfigList.querySelectorAll(".step-item").forEach(el => {
        el.style.borderTop = "";
        el.style.borderBottom = "";
      });

      if (next) {
        item.style.borderBottom = "2px solid var(--color-accent-green)";
      } else {
        item.style.borderTop = "2px solid var(--color-accent-green)";
      }
    });

    item.addEventListener("drop", (e) => {
      e.preventDefault();
      if (draggedIndex === null || draggedIndex === index) return;
      
      const rect = item.getBoundingClientRect();
      const next = (e.clientY - rect.top) / (rect.bottom - rect.top) > 0.5;
      
      let toIndex = index;
      if (next && draggedIndex < index) {
        // 下にドロップして、かつ上から持ってきた場合はそのままの位置でよいが、インデックス調整
      } else if (!next && draggedIndex > index) {
        // 上にドロップして、かつ下から持ってきた場合
      }
      
      // 各ステップの単体注水量（増分）を事前に計算しておく
      const deltas = state.steps.map((s, i) => {
        const prevPour = i > 0 ? state.steps[i - 1].pour : 0;
        return s.pour - prevPour;
      });
      
      // 配列の並び替え
      const draggedStep = state.steps.splice(draggedIndex, 1)[0];
      const draggedDelta = deltas.splice(draggedIndex, 1)[0];
      
      let targetPos = index;
      if (next && draggedIndex < index) {
        // targetPosは変わらず
      } else if (!next && draggedIndex > index) {
        // targetPosは変わらず
      } else if (next) {
        targetPos = index;
      } else {
        targetPos = index;
      }
      
      // 厳密な挿入位置の計算
      state.steps.splice(targetPos, 0, draggedStep);
      deltas.splice(targetPos, 0, draggedDelta);
      
      // 増分をもとに累積注水量を再計算する
      let runningTotal = 0;
      state.steps.forEach((s, i) => {
        // 増分が負数にならないように調整
        const d = Math.max(0, deltas[i]);
        runningTotal += d;
        s.pour = runningTotal;
      });
      
      // 最終ステップは総湯量に合わせる
      if (state.steps.length > 0) {
        state.steps[state.steps.length - 1].pour = state.waterTotal;
      }
      
      renderStepConfigList();
      renderTimerStepsList();
      drawGraph();
    });
    
    // ドラッグハンドル
    const handle = document.createElement("span");
    handle.className = "step-drag-handle";
    handle.innerHTML = "&#9776;";
    item.appendChild(handle);
    
    // ステップ名入力
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.value = step.name;
    nameInput.placeholder = `ステップ ${index + 1}`;
    nameInput.ariaLabel = `ステップ ${index + 1} の名前`;
    nameInput.addEventListener("change", (e) => {
      state.steps[index].name = e.target.value;
      renderTimerStepsList();
      updateTimerDisplay();
    });
    item.appendChild(nameInput);
    
    // 時間入力
    const timeContainer = document.createElement("div");
    timeContainer.className = "step-item-time";
    const timeInput = document.createElement("input");
    timeInput.type = "number";
    timeInput.value = step.time;
    timeInput.min = "1";
    timeInput.max = "300";
    timeInput.ariaLabel = `ステップ ${index + 1} の秒数`;
    timeInput.addEventListener("change", (e) => {
      let val = parseInt(e.target.value);
      if (isNaN(val) || val <= 0) val = 10;
      state.steps[index].time = val;
      renderTimerStepsList();
      drawGraph();
    });
    timeContainer.appendChild(timeInput);
    item.appendChild(timeContainer);
    
    // 注水量入力 (累計)
    const pourContainer = document.createElement("div");
    pourContainer.className = "step-item-pour";
    const pourInput = document.createElement("input");
    pourInput.type = "number";
    pourInput.value = step.pour;
    pourInput.min = "0";
    pourInput.max = "2000";
    pourInput.ariaLabel = `ステップ ${index + 1} の累積注水量`;
    pourInput.addEventListener("change", (e) => {
      let val = parseInt(e.target.value);
      if (isNaN(val) || val < 0) val = 0;
      state.steps[index].pour = val;
      
      // 最終ステップの注水量を総湯量に合わせる
      if (index === state.steps.length - 1) {
        state.waterTotal = val;
        elements.waterTotalInput.value = val;
        state.ratio = val / state.beans;
        elements.ratioInput.value = state.ratio.toFixed(1);
        syncHUD();
      }
      
      renderTimerStepsList();
      drawGraph();
    });
    pourContainer.appendChild(pourInput);
    item.appendChild(pourContainer);
    
    // 削除ボタン
    const btnDelete = document.createElement("button");
    btnDelete.className = "btn btn-danger btn-icon-only";
    btnDelete.style.width = "24px";
    btnDelete.style.height = "24px";
    btnDelete.innerHTML = "&times;";
    btnDelete.title = "ステップを削除";
    btnDelete.addEventListener("click", () => {
      if (state.steps.length <= 1) return; // 最低1ステップは残す
      state.steps.splice(index, 1);
      
      // 最終ステップの注水量を補正
      if (state.steps.length > 0) {
        state.steps[state.steps.length - 1].pour = state.waterTotal;
      }
      
      renderStepConfigList();
      renderTimerStepsList();
      drawGraph();
    });
    item.appendChild(btnDelete);
    
    elements.stepConfigList.appendChild(item);
  });
}

function addNewStep() {
  const lastStep = state.steps[state.steps.length - 1];
  const newPour = lastStep ? lastStep.pour : state.waterTotal;
  
  state.steps.push({
    name: "追加の注水",
    time: 30,
    pour: newPour
  });
  
  renderStepConfigList();
  renderTimerStepsList();
  drawGraph();
}

// --- タイマー画面用ステップリスト描画 ---
function renderTimerStepsList() {
  elements.timerStepsList.innerHTML = "";
  
  state.steps.forEach((step, index) => {
    const row = document.createElement("div");
    row.className = "step-row";
    row.id = `timer-step-row-${index}`;
    
    // 番号
    const num = document.createElement("div");
    num.className = "step-row-num";
    num.textContent = index + 1;
    row.appendChild(num);
    
    // 名前
    const name = document.createElement("div");
    name.className = "step-row-name";
    name.textContent = step.name;
    row.appendChild(name);
    
    // 時間
    const time = document.createElement("div");
    time.className = "step-row-time";
    time.textContent = `${step.time}秒`;
    row.appendChild(time);
    
    // 注水量
    const pour = document.createElement("div");
    pour.className = "step-row-pour";
    
    // 前のステップからの増分（注ぎ足す量）を計算
    const prevPour = index > 0 ? state.steps[index - 1].pour : 0;
    const delta = step.pour - prevPour;
    pour.textContent = `${step.pour}g (${delta >= 0 ? '+' : ''}${delta}g)`;
    
    row.appendChild(pour);
    
    elements.timerStepsList.appendChild(row);
  });
  
  updateStepRowsState();
}

function updateStepRowsState() {
  state.steps.forEach((_, index) => {
    const row = document.getElementById(`timer-step-row-${index}`);
    if (!row) return;
    
    row.classList.remove("active", "completed");
    if (index === state.currentStepIndex) {
      row.classList.add("active");
    } else if (index < state.currentStepIndex) {
      row.classList.add("completed");
    }
  });
}

// --- タイマーロジック ---
function toggleTimer() {
  // ユーザーアクションによりオーディオコンテキストを初期化（まだの場合）
  initAudioContext();
  
  if (state.isPlaying) {
    pauseTimer();
  } else {
    startTimer();
  }
}

function startTimer() {
  if (state.isPlaying) return;
  
  state.isPlaying = true;
  state.isPaused = false;
  
  elements.timerStartText.textContent = "一時停止";
  // SVGアイコンを一時停止にする
  elements.timerStartIcon.innerHTML = `<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>`;
  elements.btnTimerStart.classList.remove("btn-white");
  elements.btnTimerStart.classList.add("btn-primary");
  
  // 新規開始時の初期化
  if (state.currentStepIndex === -1) {
    state.currentStepIndex = 0;
    state.currentStepTime = state.steps[0].time;
    state.totalTime = 0;
    updateStepRowsState();
    announceStep(0);
  }
  
  // スクリーンロックの抑止を試みる
  requestWakeLock();
  
  state.timerInterval = setInterval(() => {
    tick();
  }, 1000);
  
  updateTimerDisplay();
}

function pauseTimer() {
  if (!state.isPlaying) return;
  
  state.isPlaying = false;
  state.isPaused = true;
  
  clearInterval(state.timerInterval);
  elements.timerStartText.textContent = "再開";
  // SVGアイコンを再生にする
  elements.timerStartIcon.innerHTML = `<path d="M8 5v14l11-7z"/>`;
  elements.btnTimerStart.classList.remove("btn-primary");
  elements.btnTimerStart.classList.add("btn-white");
  
  releaseWakeLock();
}

function resetTimer() {
  clearInterval(state.timerInterval);
  state.isPlaying = false;
  state.isPaused = false;
  state.currentStepIndex = -1;
  state.currentStepTime = 0;
  state.totalTime = 0;
  
  elements.timerStartText.textContent = "スタート";
  elements.timerStartIcon.innerHTML = `<path d="M8 5v14l11-7z"/>`;
  elements.btnTimerStart.classList.remove("btn-primary");
  elements.btnTimerStart.classList.add("btn-white");
  
  updateTimerDisplay();
  updateStepRowsState();
  releaseWakeLock();
  drawGraph();
}

function prevStep() {
  if (state.currentStepIndex <= 0) return;
  
  // 1つ前のステップの初めに戻る
  state.currentStepIndex--;
  state.currentStepTime = state.steps[state.currentStepIndex].time;
  
  // 合計経過時間を計算し直す
  let accTime = 0;
  for (let i = 0; i < state.currentStepIndex; i++) {
    accTime += state.steps[i].time;
  }
  state.totalTime = accTime;
  
  updateStepRowsState();
  updateTimerDisplay();
  announceStep(state.currentStepIndex);
  drawGraph();
}

function nextStep() {
  if (state.currentStepIndex === -1) {
    startTimer();
    return;
  }
  
  if (state.currentStepIndex >= state.steps.length - 1) {
    // 最後のステップが終了
    completeBrewing();
    return;
  }
  
  // 次のステップに進む
  // 直前までのステップ時間を合計時間に累積
  let accTime = 0;
  for (let i = 0; i <= state.currentStepIndex; i++) {
    accTime += state.steps[i].time;
  }
  state.totalTime = accTime;
  
  state.currentStepIndex++;
  state.currentStepTime = state.steps[state.currentStepIndex].time;
  
  updateStepRowsState();
  updateTimerDisplay();
  announceStep(state.currentStepIndex);
  drawGraph();
}

function tick() {
  state.totalTime++;
  state.currentStepTime--;
  
  // 電子音アラート（残り3秒、2秒、1秒）
  if (state.currentStepTime <= 3 && state.currentStepTime > 0) {
    playBeep(880, 0.1);
  }
  
  if (state.currentStepTime <= 0) {
    // ステップ切り替え音
    playBeep(1200, 0.25);
    nextStep();
  } else {
    updateTimerDisplay();
    drawGraph();
  }
}

function updateTimerDisplay() {
  if (state.currentStepIndex === -1) {
    elements.displayStepName.textContent = "抽出の準備完了";
    elements.displayStepTime.textContent = formatSec(state.steps[0]?.time || 0);
    elements.displayTotalTime.textContent = "0:00";
    elements.displayStepIndex.textContent = `STEP 0 / ${state.steps.length}`;
    
    // 指示の初期状態
    elements.displayCurrentPour.textContent = "0";
    elements.displayTargetPour.textContent = state.steps[0]?.pour || "0";
    elements.displayStepPourDelta.textContent = `+${state.steps[0]?.pour || 0} g`;
    elements.pourProgressFill.style.width = "0%";
    elements.instructionNextPreview.textContent = state.steps[1] ? `次は: ${state.steps[1].name}` : "最後";
    return;
  }
  
  const currentStep = state.steps[state.currentStepIndex];
  const nextStepData = state.steps[state.currentStepIndex + 1];
  
  elements.displayStepName.textContent = currentStep.name;
  elements.displayStepTime.textContent = formatSec(state.currentStepTime);
  elements.displayTotalTime.textContent = formatTotalTime(state.totalTime);
  elements.displayStepIndex.textContent = `STEP ${state.currentStepIndex + 1} / ${state.steps.length}`;
  
  // 現在の注水指示
  const prevPour = state.currentStepIndex > 0 ? state.steps[state.currentStepIndex - 1].pour : 0;
  const targetPour = currentStep.pour;
  const delta = targetPour - prevPour;
  
  elements.displayTargetPour.textContent = targetPour;
  elements.displayStepPourDelta.textContent = `+${delta} g`;
  elements.instructionNextPreview.textContent = nextStepData ? `次は: ${nextStepData.name}` : "落ちきりを待ちます";
  
  // アニメーションバーの計算（ステップ内の進捗）
  const stepProgress = (currentStep.time - state.currentStepTime) / currentStep.time;
  elements.pourProgressFill.style.width = `${stepProgress * 100}%`;
  
  // 推定の現在のリアルタイム注水量
  // ステップの時間経過に合わせて線形に注水するシミュレーション
  let simulatedPour = prevPour;
  if (delta > 0) {
    simulatedPour = Math.min(targetPour, Math.round(prevPour + (delta * stepProgress)));
  }
  elements.displayCurrentPour.textContent = simulatedPour;
}

function completeBrewing() {
  clearInterval(state.timerInterval);
  state.isPlaying = false;
  state.isPaused = false;
  
  elements.timerStartText.textContent = "もう一度";
  elements.timerStartIcon.innerHTML = `<path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/>`;
  elements.btnTimerStart.classList.remove("btn-primary");
  elements.btnTimerStart.classList.add("btn-white");
  
  elements.displayStepName.textContent = "美味しいコーヒーの完成！";
  elements.displayStepTime.textContent = "DONE";
  
  // 終了ファンファーレ
  if (state.settings.alertEnd) {
    playCompleteMelody();
  }
  
  speakText("抽出が終了しました。美味しいコーヒーをお楽しみください。");
  releaseWakeLock();
  drawGraph();
}

function playCompleteMelody() {
  if (!state.audioEnabled || !state.settings.beep || !state.audioContext) return;
  
  const now = state.audioContext.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
  notes.forEach((freq, index) => {
    setTimeout(() => {
      const osc = state.audioContext.createOscillator();
      const gain = state.audioContext.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, state.audioContext.currentTime);
      gain.gain.setValueAtTime(0.1, state.audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, state.audioContext.currentTime + 0.3);
      osc.connect(gain);
      gain.connect(state.audioContext.destination);
      osc.start();
      osc.stop(state.audioContext.currentTime + 0.3);
    }, index * 150);
  });
}

function announceStep(index) {
  if (index < 0 || index >= state.steps.length) return;
  const step = state.steps[index];
  const prevPour = index > 0 ? state.steps[index - 1].pour : 0;
  const delta = step.pour - prevPour;
  
  let phrase = "";
  if (index === 0) {
    phrase = `${step.name}。${delta}グラム、注いでください。`;
  } else if (delta === 0) {
    phrase = `${step.name}。${step.time}秒、お待ちください。`;
  } else {
    phrase = `${step.name}。${delta}グラム、累計 ${step.pour}グラムまで注いでください。`;
  }
  
  speakText(phrase);
}

// 秒数を 00 形式に変換
function formatSec(seconds) {
  if (seconds < 0) return "00";
  return seconds.toString().padStart(2, "0");
}

// 秒数を 分:秒 形式に変換
function formatTotalTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// --- リアルタイム Canvas グラフ描画 ---
function drawGraph() {
  const ctx = elements.canvas.getContext("2d");
  if (!ctx) return;
  
  // 親の幅に合わせて Canvas の実ピクセルサイズを設定 (レスポンシブ対応)
  const rect = elements.canvas.getBoundingClientRect();
  elements.canvas.width = rect.width * window.devicePixelRatio;
  elements.canvas.height = 200 * window.devicePixelRatio;
  ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
  
  const width = rect.width;
  const height = 200;
  
  // クリア
  ctx.clearRect(0, 0, width, height);
  
  // パディング
  const padL = 40;
  const padR = 20;
  const padT = 20;
  const padB = 30;
  
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;
  
  // 合計時間と総湯量の最大値取得
  let totalRecipeSec = 0;
  state.steps.forEach(s => totalRecipeSec += s.time);
  const maxWater = state.waterTotal || 100;
  
  // グリッド線描画
  ctx.strokeStyle = "#e7e7e7";
  ctx.lineWidth = 1;
  ctx.fillStyle = "rgba(0,0,0,0.58)";
  ctx.font = "10px sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  
  // Y軸目盛 (湯量)
  const yDivisions = 4;
  for (let i = 0; i <= yDivisions; i++) {
    const val = Math.round((maxWater / yDivisions) * i);
    const y = padT + chartH - (chartH * (i / yDivisions));
    
    // グリッド線
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + chartW, y);
    ctx.stroke();
    
    // ラベル
    ctx.fillText(`${val}g`, padL - 8, y);
  }
  
  // X軸目盛 (時間)
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const xDivisions = 5;
  for (let i = 0; i <= xDivisions; i++) {
    const valSec = Math.round((totalRecipeSec / xDivisions) * i);
    const x = padL + (chartW * (i / xDivisions));
    
    // グリッド線
    ctx.beginPath();
    ctx.moveTo(x, padT);
    ctx.lineTo(x, padT + chartH);
    ctx.stroke();
    
    // ラベル
    ctx.fillText(formatTotalTime(valSec), x, padT + chartH + 6);
  }
  
  // レシピ目標ラインのポイント座標計算
  const points = [];
  points.push({ x: padL, y: padT + chartH, pour: 0, time: 0 });
  
  let accumulatedSec = 0;
  state.steps.forEach((step) => {
    accumulatedSec += step.time;
    const px = padL + (chartW * (accumulatedSec / totalRecipeSec));
    const py = padT + chartH - (chartH * (step.pour / maxWater));
    points.push({ x: px, y: py, pour: step.pour, time: accumulatedSec });
  });
  
  // レシピ目標ライン (破線) の描画
  ctx.strokeStyle = "rgba(0, 117, 74, 0.4)";
  ctx.lineWidth = 2.5;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.stroke();
  ctx.setLineDash([]); // 実線に戻す
  
  // ステップ間のポイントを描画
  ctx.fillStyle = "rgba(0, 98, 65, 0.7)";
  points.forEach((pt, i) => {
    if (i === 0) return;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
    ctx.fill();
  });
  
  // 進行中の場合、現在の進捗状況を示すカラー塗りつぶし (グラデーション) または実践の描画
  if (state.currentStepIndex >= 0) {
    ctx.strokeStyle = "rgba(0, 117, 74, 0.9)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    
    let currentPlotX = padL;
    let currentPlotY = padT + chartH;
    
    // 経過時間に応じた現在位置のプロット
    const currentTotalSec = state.totalTime;
    
    let tempAccSec = 0;
    for (let i = 0; i < state.steps.length; i++) {
      const step = state.steps[i];
      const prevStepPour = i > 0 ? state.steps[i - 1].pour : 0;
      
      if (currentTotalSec >= tempAccSec + step.time) {
        // すでに完了したステップ
        tempAccSec += step.time;
        const px = padL + (chartW * (tempAccSec / totalRecipeSec));
        const py = padT + chartH - (chartH * (step.pour / maxWater));
        ctx.lineTo(px, py);
        currentPlotX = px;
        currentPlotY = py;
      } else {
        // 現在進行中のステップ
        const stepElapsed = currentTotalSec - tempAccSec;
        const stepProgress = stepElapsed / step.time;
        const simulatedPour = prevStepPour + (step.pour - prevStepPour) * stepProgress;
        
        const px = padL + (chartW * (currentTotalSec / totalRecipeSec));
        const py = padT + chartH - (chartH * (simulatedPour / maxWater));
        
        ctx.lineTo(px, py);
        currentPlotX = px;
        currentPlotY = py;
        break;
      }
    }
    
    // 抽出完了後の最後の点
    if (currentTotalSec >= totalRecipeSec) {
      const lastPt = points[points.length - 1];
      ctx.lineTo(lastPt.x, lastPt.y);
      currentPlotX = lastPt.x;
      currentPlotY = lastPt.y;
    }
    
    ctx.stroke();
    
    // 現在時刻のインジケーター縦線とドット
    ctx.strokeStyle = "rgba(203, 162, 88, 0.8)"; // Gold
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(currentPlotX, padT);
    ctx.lineTo(currentPlotX, padT + chartH);
    ctx.stroke();
    
    ctx.fillStyle = "#cba258"; // Gold dot
    ctx.beginPath();
    ctx.arc(currentPlotX, currentPlotY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

// 画面幅やコンテナサイズが変わったときにグラフを再描画する
const resizeObserver = new ResizeObserver((entries) => {
  for (let entry of entries) {
    if (entry.target === elements.canvas) {
      drawGraph();
    }
  }
});
if (elements.canvas) {
  resizeObserver.observe(elements.canvas);
}

// --- マイレシピ (Local Storage) の保存と読み込み ---
function saveCustomRecipe() {
  const name = elements.inputRecipeName.value.trim();
  if (!name) {
    alert("レシピ名を入力してください。");
    return;
  }
  
  const newRecipe = {
    id: "custom_" + Date.now(),
    name: name,
    beans: state.beans,
    temp: state.temp,
    ratio: state.ratio,
    steps: JSON.parse(JSON.stringify(state.steps))
  };
  
  let saved = [];
  try {
    const raw = localStorage.getItem("driptimer_saved_recipes");
    if (raw) saved = JSON.parse(raw);
  } catch (e) {
    console.error("ローカルストレージからの読み込みに失敗しました:", e);
  }
  
  saved.push(newRecipe);
  localStorage.setItem("driptimer_saved_recipes", JSON.stringify(saved));
  
  elements.inputRecipeName.value = "";
  loadSavedRecipes();
  
  // 保存成功アラート（簡素に）
  alert(`マイレシピ「${name}」を保存しました。`);
}

function loadSavedRecipes() {
  elements.savedRecipesList.innerHTML = "";
  
  let saved = [];
  try {
    const raw = localStorage.getItem("driptimer_saved_recipes");
    if (raw) saved = JSON.parse(raw);
  } catch (e) {
    console.error("ローカルストレージからの読み込みに失敗しました:", e);
  }
  
  if (saved.length === 0) {
    elements.savedRecipesList.innerHTML = `<p class="text-soft" style="font-size: 1.3rem; padding: var(--space-2) 0;">保存されたマイレシピはありません。</p>`;
    return;
  }
  
  saved.forEach((recipe) => {
    const item = document.createElement("div");
    item.className = "saved-recipe-item";
    
    const info = document.createElement("div");
    info.className = "saved-recipe-info";
    
    const name = document.createElement("div");
    name.className = "saved-recipe-name";
    name.textContent = recipe.name;
    info.appendChild(name);
    
    const meta = document.createElement("div");
    meta.className = "saved-recipe-meta";
    let totalSec = 0;
    recipe.steps.forEach(s => totalSec += s.time);
    meta.textContent = `${recipe.beans}g | ${recipe.temp}℃ | ${formatTotalTime(totalSec)} | ${recipe.steps.length}ステップ`;
    info.appendChild(meta);
    
    item.appendChild(info);
    
    // アクションボタンコンテナ
    const actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.gap = "8px";
    
    // 呼び出しボタン
    const btnLoad = document.createElement("button");
    btnLoad.className = "btn btn-outline";
    btnLoad.style.padding = "4px 12px";
    btnLoad.style.fontSize = "1.2rem";
    btnLoad.textContent = "適用";
    btnLoad.addEventListener("click", () => {
      // プリセットチップのアクティブを外す
      elements.presetsContainer.querySelectorAll(".preset-chip").forEach(c => c.classList.remove("active"));
      applyPreset(recipe);
    });
    actions.appendChild(btnLoad);
    
    // 削除ボタン
    const btnDel = document.createElement("button");
    btnDel.className = "btn btn-danger btn-icon-only";
    btnDel.style.width = "28px";
    btnDel.style.height = "28px";
    btnDel.innerHTML = "&times;";
    btnDel.title = "レシピを削除";
    btnDel.addEventListener("click", () => {
      if (confirm(`マイレシピ「${recipe.name}」を削除しますか？`)) {
        deleteRecipe(recipe.id);
      }
    });
    actions.appendChild(btnDel);
    
    item.appendChild(actions);
    
    elements.savedRecipesList.appendChild(item);
  });
}

function deleteRecipe(id) {
  let saved = [];
  try {
    const raw = localStorage.getItem("driptimer_saved_recipes");
    if (raw) saved = JSON.parse(raw);
  } catch (e) {
    console.error(e);
  }
  
  saved = saved.filter(r => r.id !== id);
  localStorage.setItem("driptimer_saved_recipes", JSON.stringify(saved));
  loadSavedRecipes();
}

// --- 設定モーダル制御 ---
function openSettingsModal() {
  elements.switchVoiceGuide.checked = state.settings.voiceGuide;
  elements.switchBeep.checked = state.settings.beep;
  elements.switchAlertEnd.checked = state.settings.alertEnd;
  elements.switchWakeLock.checked = state.settings.wakeLock;
  
  elements.settingsOverlay.classList.add("active");
}

function closeSettingsModal() {
  elements.settingsOverlay.classList.remove("active");
}

function saveSettings() {
  state.settings.voiceGuide = elements.switchVoiceGuide.checked;
  state.settings.beep = elements.switchBeep.checked;
  state.settings.alertEnd = elements.switchAlertEnd.checked;
  state.settings.wakeLock = elements.switchWakeLock.checked;
  
  try {
    localStorage.setItem("driptimer_settings", JSON.stringify(state.settings));
  } catch (e) {
    console.error(e);
  }
  
  closeSettingsModal();
}

function loadSettings() {
  try {
    const raw = localStorage.getItem("driptimer_settings");
    if (raw) {
      state.settings = JSON.parse(raw);
    }
  } catch (e) {
    console.error(e);
  }
}

// --- スクリーンロック制御 (Screen Wake Lock API) ---
async function requestWakeLock() {
  if (!state.settings.wakeLock || !('wakeLock' in navigator)) return;
  try {
    state.wakeLockSentinel = await navigator.wakeLock.request('screen');
    state.wakeLockSentinel.addEventListener('release', () => {
      console.log('Wake Lock was released');
    });
    console.log('Wake Lock is active');
  } catch (err) {
    console.error(`${err.name}, ${err.message}`);
  }
}

function releaseWakeLock() {
  if (state.wakeLockSentinel) {
    state.wakeLockSentinel.release();
    state.wakeLockSentinel = null;
  }
}

// --- フローティングボタン (Frap) / ヘルプダイアログ ---
function showHelpModal() {
  // 既存のモーダルを使ってオーバーレイするヘルプテキストを構築
  alert(`【プロの抽出テクニック】
1. 蒸らし（ブルーム）
お湯を少量注いで豆全体のガスを抜きます。豆の重さの2〜3倍のお湯を注ぎ、30〜40秒待ちます。新鮮な豆ほど膨らみます。

2. 注ぎのペース
ドリップライン（注水遷移グラフ）の破線に沿って、丁寧にお湯を注いでください。中央から「の」の字を書くように注ぎます。

3. 湯温と味の調整
湯温が高い（93℃以上）と苦味やコクが出やすく、低い（85〜90℃）とまろやかで酸味の引き立つすっきりした味になります。

4. 抽出比率 (Brew Ratio)
1:15が世界的な標準バランスです。濃くしたい場合は1:13程度にし、すっきりとさせたい場合は1:16程度で抽出してください。`);
}
