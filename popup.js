// YouTube Clip Cutter - Popup Script

const els = {
  emptyState: document.getElementById('empty-state'),
  openYoutubeBtn: document.getElementById('open-youtube-btn'),
  mainView: document.getElementById('main-view'),
  videoTitle: document.getElementById('video-title'),
  currentTime: document.getElementById('current-time'),
  totalDuration: document.getElementById('total-duration'),
  recordingCard: document.getElementById('recording-card'),
  recPercent: document.getElementById('rec-percent'),
  recRange: document.getElementById('rec-range'),
  recProgressBar: document.getElementById('rec-progress-bar'),
  recCancelBtn: document.getElementById('rec-cancel-btn'),
  recSaveBtn: document.getElementById('rec-save-btn'),
  selectorCard: document.getElementById('selector-card'),
  startInput: document.getElementById('start-input'),
  endInput: document.getElementById('end-input'),
  setStartBtn: document.getElementById('set-start-btn'),
  setEndBtn: document.getElementById('set-end-btn'),
  jumpStartBtn: document.getElementById('jump-start-btn'),
  jumpEndBtn: document.getElementById('jump-end-btn'),
  clipDurationLabel: document.getElementById('clip-duration-label'),
  errorBanner: document.getElementById('error-banner'),
  previewBtn: document.getElementById('preview-btn'),
  cutBtn: document.getElementById('cut-btn'),
  historyList: document.getElementById('history-list'),
  clearHistoryBtn: document.getElementById('clear-history-btn')
};

let activeTabId = null;
let videoDuration = 0;
let lastVideoTime = 0;
let initializedDefaults = false;

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${String(hrs).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`;
}

function parseTime(str) {
  const clean = (str || '').trim();
  if (!clean) return NaN;
  if (/^\d+(\.\d+)?$/.test(clean)) {
    return Number(clean);
  }
  const parts = clean.split(':').map((p) => p.trim());
  if (parts.length < 2 || parts.length > 3) return NaN;
  if (parts.some((p) => !/^\d+$/.test(p))) return NaN;

  const nums = parts.map(Number);
  if (parts.length === 2) {
    const [m, s] = nums;
    if (s >= 60) return NaN;
    return m * 60 + s;
  }
  const [h, m, s] = nums;
  if (m >= 60 || s >= 60) return NaN;
  return h * 3600 + m * 60 + s;
}

function showError(msg) {
  if (!msg) {
    els.errorBanner.classList.add('hidden');
    els.errorBanner.textContent = '';
  } else {
    els.errorBanner.textContent = msg;
    els.errorBanner.classList.remove('hidden');
  }
}

function validateRange() {
  const start = parseTime(els.startInput.value);
  const end = parseTime(els.endInput.value);

  if (Number.isNaN(start) || Number.isNaN(end)) {
    els.clipDurationLabel.textContent = 'Clip length: --:--';
    showError('Enter valid timestamps like 05:20 or 01:05:20.');
    return null;
  }
  if (start < 0) {
    showError('Start time cannot be negative.');
    return null;
  }
  if (end <= start) {
    els.clipDurationLabel.textContent = 'Clip length: 00:00';
    showError('End time must be after Start time.');
    return null;
  }
  if (videoDuration > 0 && end > videoDuration + 0.5) {
    showError(`End time exceeds video length (${formatTime(videoDuration)}).`);
    return null;
  }

  showError('');
  const len = Math.round(end - start);
  els.clipDurationLabel.textContent = `Clip length: ${formatTime(len)} (${len}s)`;
  return { start, end };
}

function sendTabMessage(payload) {
  return new Promise((resolve) => {
    if (!activeTabId) {
      resolve(null);
      return;
    }
    chrome.tabs.sendMessage(activeTabId, payload, (response) => {
      if (chrome.runtime.lastError) {
        resolve(null);
      } else {
        resolve(response);
      }
    });
  });
}

async function renderHistory() {
  const data = await chrome.storage.local.get({ clipHistory: [] });
  const history = Array.isArray(data.clipHistory) ? data.clipHistory : [];
  els.historyList.innerHTML = '';

  if (history.length === 0) {
    const li = document.createElement('li');
    li.className = 'history-empty';
    li.textContent = 'No clips cut yet.';
    els.historyList.appendChild(li);
    return;
  }

  for (const item of history) {
    const li = document.createElement('li');
    li.className = 'history-item';

    const title = document.createElement('span');
    title.className = 'history-item-title';
    title.textContent = item.title || item.filename;
    title.title = item.filename || '';

    const meta = document.createElement('span');
    meta.className = 'history-item-meta';
    meta.textContent = `${item.range} (${item.sizeMB} MB)`;

    li.appendChild(title);
    li.appendChild(meta);
    els.historyList.appendChild(li);
  }
}

function updateUI(info) {
  if (!info || !info.onWatchPage) {
    els.emptyState.classList.remove('hidden');
    els.mainView.classList.add('hidden');
    return;
  }

  els.emptyState.classList.add('hidden');
  els.mainView.classList.remove('hidden');

  videoDuration = info.duration || 0;
  lastVideoTime = info.currentTime || 0;

  els.videoTitle.textContent = info.title || 'YouTube Video';
  els.currentTime.textContent = formatTime(lastVideoTime);
  els.totalDuration.textContent = formatTime(videoDuration);

  if (!initializedDefaults && videoDuration > 0) {
    initializedDefaults = true;
    const defaultStart = Math.floor(lastVideoTime);
    const defaultEnd = Math.min(Math.floor(videoDuration), defaultStart + 30);
    els.startInput.value = formatTime(defaultStart);
    els.endInput.value = formatTime(defaultEnd > defaultStart ? defaultEnd : Math.floor(videoDuration));
    validateRange();
  }

  const rec = info.recording;
  if (rec && rec.isRecording) {
    els.recordingCard.classList.remove('hidden');
    els.selectorCard.classList.add('hidden');
    els.recPercent.textContent = `${rec.progress}%`;
    els.recRange.textContent = `${formatTime(rec.startTime)} → ${formatTime(rec.endTime)} (${Math.floor(rec.elapsed)}s / ${Math.ceil(rec.total)}s)`;
    els.recProgressBar.style.width = `${rec.progress}%`;
  } else {
    els.recordingCard.classList.add('hidden');
    els.selectorCard.classList.remove('hidden');
  }
}

async function pollState() {
  const info = await sendTabMessage({ type: 'GET_VIDEO_INFO' });
  updateUI(info);
}

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTabId = tab ? tab.id : null;

  await pollState();
  await renderHistory();

  setInterval(async () => {
    await pollState();
    await renderHistory();
  }, 450);
}

els.openYoutubeBtn.addEventListener('click', () => {
  chrome.tabs.create({ url: 'https://www.youtube.com' });
});

els.startInput.addEventListener('input', validateRange);
els.endInput.addEventListener('input', validateRange);

els.setStartBtn.addEventListener('click', () => {
  els.startInput.value = formatTime(lastVideoTime);
  validateRange();
});

els.setEndBtn.addEventListener('click', () => {
  els.endInput.value = formatTime(lastVideoTime);
  validateRange();
});

els.jumpStartBtn.addEventListener('click', async () => {
  const t = parseTime(els.startInput.value);
  if (!Number.isNaN(t)) {
    await sendTabMessage({ type: 'SEEK_TO', time: t });
  }
});

els.jumpEndBtn.addEventListener('click', async () => {
  const t = parseTime(els.endInput.value);
  if (!Number.isNaN(t)) {
    await sendTabMessage({ type: 'SEEK_TO', time: t });
  }
});

els.previewBtn.addEventListener('click', async () => {
  const range = validateRange();
  if (!range) return;
  const res = await sendTabMessage({
    type: 'PREVIEW_CLIP',
    startTime: range.start,
    endTime: range.end
  });
  if (res && !res.ok && res.error) {
    showError(res.error);
  }
});

els.cutBtn.addEventListener('click', async () => {
  const range = validateRange();
  if (!range) return;
  els.cutBtn.disabled = true;
  const res = await sendTabMessage({
    type: 'START_CLIP',
    startTime: range.start,
    endTime: range.end
  });
  els.cutBtn.disabled = false;
  if (!res) {
    showError('Could not connect to the YouTube tab. Refresh the YouTube page and try again.');
  } else if (!res.ok) {
    showError(res.error || 'Failed to start clip recording.');
  } else {
    await pollState();
  }
});

els.recSaveBtn.addEventListener('click', async () => {
  await sendTabMessage({ type: 'STOP_CLIP', discard: false });
  await pollState();
  await renderHistory();
});

els.recCancelBtn.addEventListener('click', async () => {
  await sendTabMessage({ type: 'STOP_CLIP', discard: true });
  await pollState();
});

els.clearHistoryBtn.addEventListener('click', async () => {
  await chrome.storage.local.set({ clipHistory: [] });
  await renderHistory();
});

init();
