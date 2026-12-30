import {
  MODEL_CONFIG,
  RADIO_PRESETS,
  DEMO_TRACKS,
  RECENT_CALLS,
  EQ_PRESETS,
  QUICK_REMOTE_ACTIONS,
  DEFAULT_BROKEN_KEYS,
  createCommandPacket,
  getCanReference,
  playTactileClick,
  triggerHaptic,
} from './protocol.js';

import {
  DEFAULT_BRIDGE_CONFIG,
  KNOWN_BLE_PROFILES,
  detectCapabilities,
  ConnectionManager,
} from './transports.js';

const STORAGE_KEY = 'vw_rcd340_remote_v1';

function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function savePersisted() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        model: state.model,
        backlight: state.backlight,
        clickFx: state.clickFx,
        brightness: state.brightness,
        presets: state.presets,
        sound: state.sound,
        bridge: state.bridge,
        layoutMode: state.layoutMode,
        brokenKeys: state.brokenKeys,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

const saved = loadSaved();

const state = {
  model: saved.model && MODEL_CONFIG[saved.model] ? saved.model : 'rcd340_plus',
  layoutMode: saved.layoutMode === 'remote' || saved.layoutMode === 'full'
    ? saved.layoutMode
    : (window.innerWidth <= 768 ? 'remote' : 'full'),
  brokenKeys: Array.isArray(saved.brokenKeys) ? saved.brokenKeys : [...DEFAULT_BROKEN_KEYS],
  editingBroken: false,
  backlight: saved.backlight === 'white' ? 'white' : 'red',
  clickFx: typeof saved.clickFx === 'boolean' ? saved.clickFx : true,
  power: true,
  view: 'radio', // 'radio' | 'media' | 'phone' | 'app' | 'setup' | 'sound' | 'car'
  volume: 14,
  muted: false,
  tuneAngle: 0,
  brightness: typeof saved.brightness === 'number' ? saved.brightness : 92,

  // Radio state
  band: 'FM',
  fmFreq: 98.3,
  amFreq: 738,
  stationName: 'Radio Mirchi',
  savingPreset: false,
  scanning: false,
  presets: saved.presets || structuredClone(RADIO_PRESETS),

  // Media state
  mediaSource: 'BT AUDIO',
  trackIndex: 0,
  playing: false,
  trackPos: 62,
  shuffle: false,
  repeat: false,

  // Phone state
  dialNumber: '',
  inCall: false,
  callTarget: '',
  callSeconds: 0,

  // App-Connect state
  activeProjection: null, // 'carplay' | 'aauto' | 'mirror' | null

  // Sound state
  sound: saved.sound || {
    preset: 'flat',
    bass: 0,
    mid: 0,
    treble: 0,
    balance: 0, // -10 (L) to +10 (R)
    fader: 0,   // -10 (R) to +10 (F)
    loudness: true,
    gala: true,
  },

  // Car OPS state
  opsActive: true,

  // Bridge configuration
  bridge: { ...DEFAULT_BRIDGE_CONFIG, ...(saved.bridge || {}) },

  // Logs
  logs: [],
};

// ---------- DOM References ----------
const el = {
  body: document.body,
  headunit: document.getElementById('headunit'),
  modelSubtitle: document.getElementById('modelSubtitle'),
  partNumberLabel: document.getElementById('partNumberLabel'),
  screenModelTag: document.getElementById('screenModelTag'),
  backlightToggle: document.getElementById('backlightToggle'),
  backlightLabel: document.getElementById('backlightLabel'),
  soundClickToggle: document.getElementById('soundClickToggle'),
  leftBtnStack: document.getElementById('leftBtnStack'),
  rightBtnStack: document.getElementById('rightBtnStack'),
  screenBody: document.getElementById('screenBody'),
  screenDimmer: document.getElementById('screenDimmer'),
  screenClock: document.getElementById('screenClock'),
  standbyOverlay: document.getElementById('standbyOverlay'),
  standbyClock: document.getElementById('standbyClock'),
  standbyWakeBtn: document.getElementById('standbyWakeBtn'),
  osdOverlay: document.getElementById('osdOverlay'),
  osdLabel: document.getElementById('osdLabel'),
  osdFill: document.getElementById('osdFill'),
  osdVal: document.getElementById('osdVal'),

  sbConnBadge: document.getElementById('sbConnBadge'),
  sbMute: document.getElementById('sbMute'),
  sbBt: document.getElementById('sbBt'),
  sbWifi: document.getElementById('sbWifi'),
  sbUsb: document.getElementById('sbUsb'),

  volKnob: document.getElementById('volKnob'),
  volDial: document.getElementById('volDial'),
  volDownBtn: document.getElementById('volDownBtn'),
  volUpBtn: document.getElementById('volUpBtn'),
  powerBtn: document.getElementById('powerBtn'),

  tuneKnob: document.getElementById('tuneKnob'),
  tuneDial: document.getElementById('tuneDial'),
  tunePrevBtn: document.getElementById('tunePrevBtn'),
  tuneNextBtn: document.getElementById('tuneNextBtn'),
  okBtn: document.getElementById('okBtn'),

  portSd: document.getElementById('portSd'),
  portAux: document.getElementById('portAux'),
  portUsb: document.getElementById('portUsb'),

  mfswMuteBtn: document.getElementById('mfswMuteBtn'),
  mfswPlayBtn: document.getElementById('mfswPlayBtn'),

  modeIndicator: document.getElementById('modeIndicator'),
  modeText: document.getElementById('modeText'),

  // Connection buttons
  btnConnectBt: document.getElementById('btnConnectBt'),
  btnConnectWifi: document.getElementById('btnConnectWifi'),
  btnConnectUsb: document.getElementById('btnConnectUsb'),
  btStatusText: document.getElementById('btStatusText'),
  wifiStatusText: document.getElementById('wifiStatusText'),
  usbStatusText: document.getElementById('usbStatusText'),
  btStatusPill: document.getElementById('btStatusPill'),
  wifiStatusPill: document.getElementById('wifiStatusPill'),
  usbStatusPill: document.getElementById('usbStatusPill'),

  // Diagnostics
  consoleToggle: document.getElementById('consoleToggle'),
  consoleBody: document.getElementById('consoleBody'),
  capRow: document.getElementById('capRow'),
  logList: document.getElementById('logList'),
  logCount: document.getElementById('logCount'),
  copyLogBtn: document.getElementById('copyLogBtn'),
  clearLogBtn: document.getElementById('clearLogBtn'),

  // Modal
  openGuideBtn: document.getElementById('openGuideBtn'),
  bridgeModal: document.getElementById('bridgeModal'),
  closeModalBtn: document.getElementById('closeModalBtn'),
  wifiModeSelect: document.getElementById('wifiModeSelect'),
  wifiWsField: document.getElementById('wifiWsField'),
  wifiHttpField: document.getElementById('wifiHttpField'),
  wifiUrlInput: document.getElementById('wifiUrlInput'),
  wifiHttpInput: document.getElementById('wifiHttpInput'),
  wifiAutoReconnectInput: document.getElementById('wifiAutoReconnectInput'),
  modalPingBtn: document.getElementById('modalPingBtn'),
  mobileAccessBtn: document.getElementById('mobileAccessBtn'),
  shareUrlInput: document.getElementById('shareUrlInput'),
  copyShareUrlBtn: document.getElementById('copyShareUrlBtn'),

  // Quick Remote Deck
  quickRemoteSection: document.getElementById('quickRemoteSection'),
  qrPriorityGrid: document.getElementById('qrPriorityGrid'),
  qrSecondaryGrid: document.getElementById('qrSecondaryGrid'),
  qrEditHint: document.getElementById('qrEditHint'),
  editBrokenBtn: document.getElementById('editBrokenBtn'),
  lastCmdPill: document.getElementById('lastCmdPill'),
  qrVolReadout: document.getElementById('qrVolReadout'),
  qrMuteBtn: document.getElementById('qrMuteBtn'),
  qrPowerBtn: document.getElementById('qrPowerBtn'),
  qrPlayBtn: document.getElementById('qrPlayBtn'),
  headunitWrapper: document.getElementById('headunitWrapper'),
  btProfilePreset: document.getElementById('btProfilePreset'),
  btServiceInput: document.getElementById('btServiceInput'),
  btTxInput: document.getElementById('btTxInput'),
  btRxInput: document.getElementById('btRxInput'),
  usbModeSelect: document.getElementById('usbModeSelect'),
  usbBaudField: document.getElementById('usbBaudField'),
  usbBaudSelect: document.getElementById('usbBaudSelect'),
  modalConnectWifi: document.getElementById('modalConnectWifi'),
  modalConnectBt: document.getElementById('modalConnectBt'),
  modalConnectUsb: document.getElementById('modalConnectUsb'),

  toastStack: document.getElementById('toastStack'),
};

// ---------- Helpers ----------
function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function showToast(message, type = 'info') {
  const div = document.createElement('div');
  div.className = `toast ${type}`;
  div.textContent = message;
  el.toastStack.appendChild(div);
  setTimeout(() => {
    div.style.opacity = '0';
    div.style.transform = 'translateY(8px)';
    div.style.transition = 'all 0.2s ease';
    setTimeout(() => div.remove(), 220);
  }, 3600);
}

let osdTimer = null;
function showOsd(label, valueText, percent = 0) {
  el.osdLabel.textContent = label;
  el.osdVal.textContent = valueText;
  el.osdFill.style.width = `${Math.max(0, Math.min(100, percent))}%`;
  el.osdOverlay.classList.add('show');
  clearTimeout(osdTimer);
  osdTimer = setTimeout(() => el.osdOverlay.classList.remove('show'), 1400);
}

function addLog(tag, channel, message) {
  const ts = new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  state.logs.unshift({ ts, tag, channel, message });
  if (state.logs.length > 100) state.logs.pop();
  el.logCount.textContent = String(state.logs.length);
  renderLogs();
}

function renderLogs() {
  if (!state.logs.length) {
    el.logList.innerHTML = '<div class="log-entry"><span class="log-ts">--:--:--</span><span class="log-tag sys">INFO</span><span class="log-msg">Press any button or turn a knob to see commands and CAN bridge frames.</span></div>';
    return;
  }
  el.logList.innerHTML = state.logs
    .slice(0, 40)
    .map(
      (entry) =>
        `<div class="log-entry"><span class="log-ts">${entry.ts}</span><span class="log-tag ${entry.tag}">${entry.channel}</span><span class="log-msg">${escapeHtml(entry.message)}</span></div>`
    )
    .join('');
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

// ---------- Connection Manager ----------
const connManager = new ConnectionManager({
  onLog: (tag, ch, msg) => addLog(tag, ch, msg),
  onStatusChange: (type, statusObj, activeType) => updateConnectionUi(type, statusObj, activeType),
  onRx: (ch, raw) => {
    addLog('rx', ch, raw);
    handleBridgeRx(raw);
  },
});

function handleBridgeRx(raw) {
  try {
    const msg = JSON.parse(raw);
    if (typeof msg.volume === 'number') {
      state.volume = Math.max(0, Math.min(30, Math.round(msg.volume)));
      updateKnobVisuals();
      showOsd('VOL', String(state.volume), (state.volume / 30) * 100);
    }
    if (typeof msg.muted === 'boolean') {
      state.muted = msg.muted;
      updateStatusBar();
    }
    if (typeof msg.power === 'boolean') {
      state.power = msg.power;
      renderPowerState();
    }
  } catch {
    // Non-JSON bridge telemetry is still visible in the log
  }
}

function getDefaultSub(type) {
  if (type === 'bt') return 'BLE Bridge · Tap to connect';
  if (type === 'wifi') {
    const target = state.bridge.wifiMode === 'http' ? state.bridge.wifiHttpUrl : state.bridge.wifiUrl;
    return `${target.replace(/^wss?:\/\/|^https?:\/\//i, '')} · Tap to connect`;
  }
  return state.bridge.usbMode === 'webusb'
    ? 'WebUSB · Tap to connect'
    : `Serial ${state.bridge.usbBaudRate} · Tap to connect`;
}

function updateConnectionUi(type, statusObj, activeType) {
  const card = document.querySelector(`.conn-card[data-conn="${type}"]`);
  const prevStatus = card.dataset.status;
  const btn = type === 'bt' ? el.btnConnectBt : type === 'wifi' ? el.btnConnectWifi : el.btnConnectUsb;
  const sub = type === 'bt' ? el.btStatusText : type === 'wifi' ? el.wifiStatusText : el.usbStatusText;
  const pill = type === 'bt' ? el.btStatusPill : type === 'wifi' ? el.wifiStatusPill : el.usbStatusPill;

  card.dataset.status = statusObj.status;
  btn.setAttribute('aria-pressed', statusObj.status === 'connected' ? 'true' : 'false');

  if (typeof window !== 'undefined' && window.RCD340Android && prevStatus !== statusObj.status) {
    if (statusObj.status === 'connected') {
      showToast(`Connected via ${type.toUpperCase()} (${statusObj.detail})`, 'ok');
    } else if (statusObj.status === 'error') {
      showToast(statusObj.detail, 'err');
    }
  }

  const pillText = pill.querySelector('span:last-child');
  if (statusObj.status === 'connected') {
    pillText.textContent = 'Live';
    sub.textContent = `Connected: ${statusObj.detail} (tap to disconnect)`;
  } else if (statusObj.status === 'connecting') {
    pillText.textContent = 'Wait';
    sub.textContent = statusObj.detail;
  } else if (statusObj.status === 'error') {
    pillText.textContent = 'Retry';
    sub.textContent = statusObj.detail;
  } else {
    pillText.textContent = 'Off';
    sub.textContent = getDefaultSub(type);
  }

  // Update global mode banner & screen status bar
  if (activeType) {
    const label = activeType === 'bt' ? 'BLUETOOTH BLE' : activeType === 'wifi' ? 'WI-FI BRIDGE' : 'USB CABLE';
    el.modeIndicator.className = 'mode-indicator live';
    el.modeText.textContent = `LIVE VIA ${label} — Commands transmitting to bridge`;
    el.sbConnBadge.textContent = activeType.toUpperCase();
    el.sbConnBadge.classList.add('live');
  } else {
    el.modeIndicator.className = 'mode-indicator sim';
    el.modeText.textContent = 'SIMULATOR MODE — All buttons active locally';
    el.sbConnBadge.textContent = 'SIM';
    el.sbConnBadge.classList.remove('live');
  }

  el.sbBt.classList.toggle('active', connManager.states.bt.status === 'connected');
  el.sbWifi.classList.toggle('active', connManager.states.wifi.status === 'connected');
  el.sbUsb.classList.toggle('active', connManager.states.usb.status === 'connected');
  el.portUsb.classList.toggle('usb-live', connManager.states.usb.status === 'connected');
}

async function handleConnectToggle(type) {
  playTactileClick('button', state.clickFx);
  triggerHaptic(14, state.clickFx);

  if (connManager.states[type].status === 'connected') {
    await connManager.disconnect(type);
    showToast(`${type.toUpperCase()} disconnected. Switched to Simulator Mode.`, 'info');
    return;
  }

  try {
    const res = await connManager.connect(type, state.bridge);
    if (!res?.pending) {
      showToast(`Connected via ${type.toUpperCase()} (${res.label})`, 'ok');
      sendCommand('HELLO', { client: 'vw-rcd340-web-remote' });
    }
  } catch (err) {
    showToast(err.message, 'err');
  }
}

async function sendCommand(cmd, payload = {}) {
  const packet = createCommandPacket(cmd, payload, state.model);
  const canRef = getCanReference(cmd);
  const res = await connManager.send(packet);
  addLog(
    'tx',
    res.sent ? res.transport : 'SIM',
    `${JSON.stringify(packet)}  // ${canRef}`
  );
  if (el.lastCmdPill) {
    const detail = payload.source || payload.mode || payload.view || (typeof payload.value !== 'undefined' ? payload.value : '');
    const channel = res.sent ? res.transport : 'SIM';
    el.lastCmdPill.textContent = `${channel}: ${cmd}${detail ? ' · ' + detail : ''}`;
    el.lastCmdPill.classList.toggle('live', !!res.sent);
  }
  return res;
}

const QR_ICONS = {
  usb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="7" r="1.8"/><circle cx="18" cy="10" r="1.8"/><path d="M12 21V5"/><path d="M9 4l3-2 3 2"/><path d="M12 15l-4-3V8"/><path d="M12 17l5-3v-2.2"/><circle cx="12" cy="20" r="1.6"/></svg>',
  carplay: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="14" rx="3"/><polygon points="10 8.5 15.5 11 10 13.5 10 8.5" fill="currentColor" stroke="none"/><line x1="8" y1="21" x2="16" y2="21"/></svg>',
  setup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1z"/></svg>',
  aauto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 3 20 19 12 15 4 19 12 3"/></svg>',
  app: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  media: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  bt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="6.5 6.5 17.5 17.5 12 23 12 1 17.5 6.5 6.5 17.5"/></svg>',
  sd: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h9l4 4v14H6z"/><line x1="9" y1="7" x2="9" y2="10"/><line x1="12" y1="7" x2="12" y2="10"/><line x1="15" y1="7" x2="15" y2="10"/></svg>',
  aux: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>',
  radio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
  sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>',
};

function isQuickActionActive(id) {
  if (id === 'usb') return state.view === 'media' && state.mediaSource === 'USB';
  if (id === 'bt_audio') return state.view === 'media' && state.mediaSource === 'BT AUDIO';
  if (id === 'sd') return state.view === 'media' && state.mediaSource === 'SD';
  if (id === 'aux') return state.view === 'media' && state.mediaSource === 'AUX';
  if (id === 'carplay') return state.activeProjection === 'carplay';
  if (id === 'aauto') return state.activeProjection === 'aauto';
  return state.view === id;
}

function applyLayoutMode() {
  el.body.dataset.layout = state.layoutMode;
  document.querySelectorAll('.seg-btn[data-layout]').forEach((b) => {
    const active = b.dataset.layout === state.layoutMode;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  });
}

function renderQuickRemote() {
  const brokenSet = new Set(state.brokenKeys);
  const priority = QUICK_REMOTE_ACTIONS.filter((a) => brokenSet.has(a.id));
  const secondary = QUICK_REMOTE_ACTIONS.filter((a) => !brokenSet.has(a.id));

  el.editBrokenBtn.textContent = state.editingBroken ? 'Done' : 'Mark Broken';
  el.editBrokenBtn.setAttribute('aria-pressed', String(state.editingBroken));
  el.editBrokenBtn.classList.toggle('active-edit', state.editingBroken);
  el.qrEditHint.hidden = !state.editingBroken;
  el.quickRemoteSection.classList.toggle('editing', state.editingBroken);

  const renderTile = (a, isPriority) => {
    const active = isQuickActionActive(a.id);
    const badge = isPriority
      ? '<span class="qr-badge broken">BROKEN KEY</span>'
      : a.hardwareOk
        ? '<span class="qr-badge ok">HW OK</span>'
        : '';
    return `<button type="button" class="qr-tile ${isPriority ? 'priority' : ''} ${active ? 'active' : ''}" data-qid="${a.id}" data-icon="${a.icon}">
      <span class="qr-icon" aria-hidden="true">${QR_ICONS[a.icon] || ''}</span>
      <span class="qr-meta">
        <span class="qr-label">${a.label}</span>
        <span class="qr-sub-txt">${a.sub}</span>
      </span>
      ${badge}
    </button>`;
  };

  el.qrPriorityGrid.innerHTML = priority.length
    ? priority.map((a) => renderTile(a, true)).join('')
    : '<div class="qr-empty">No broken buttons pinned. Tap <strong>Mark Broken</strong> to pin priority keys.</div>';

  el.qrSecondaryGrid.innerHTML = secondary.map((a) => renderTile(a, false)).join('');

  el.quickRemoteSection.querySelectorAll('.qr-tile').forEach((tile) => {
    tile.addEventListener('click', () => handleQuickTileClick(tile.dataset.qid));
  });
}

async function handleQuickTileClick(id) {
  playTactileClick('button', state.clickFx);
  triggerHaptic(14, state.clickFx);

  if (state.editingBroken) {
    const idx = state.brokenKeys.indexOf(id);
    if (idx >= 0) state.brokenKeys.splice(idx, 1);
    else state.brokenKeys.push(id);
    savePersisted();
    renderQuickRemote();
    return;
  }

  if (!state.power) {
    state.power = true;
    renderPowerState();
  }

  if (id === 'usb') {
    state.view = 'media';
    state.mediaSource = 'USB';
    const match = DEMO_TRACKS.findIndex((t) => t.source === 'USB');
    if (match >= 0) { state.trackIndex = match; state.trackPos = 0; }
    await sendCommand('SOURCE_SELECT', { source: 'USB', macro: 'media_to_usb' });
    showOsd('SOURCE', 'USB', 100);
    showToast(connManager.activeType ? 'Sent USB select to stereo.' : 'USB selected (Simulator Mode).', 'info');
  } else if (id === 'bt_audio' || id === 'sd' || id === 'aux') {
    const map = { bt_audio: 'BT AUDIO', sd: 'SD', aux: 'AUX' };
    state.view = 'media';
    state.mediaSource = map[id];
    const match = DEMO_TRACKS.findIndex((t) => t.source === state.mediaSource);
    if (match >= 0) { state.trackIndex = match; state.trackPos = 0; }
    await sendCommand('SOURCE_SELECT', { source: state.mediaSource });
    showOsd('SOURCE', state.mediaSource, 100);
  } else if (id === 'carplay' || id === 'aauto') {
    const mode = id;
    state.activeProjection = state.activeProjection === mode ? null : mode;
    if (state.model === 'rcd340_plus') state.view = 'app';
    await sendCommand('APP_CONNECT', { mode: state.activeProjection || 'exit' });
    const label = mode === 'carplay' ? 'Apple CarPlay' : 'Android Auto';
    showOsd(mode === 'carplay' ? 'CARPLAY' : 'A-AUTO', state.activeProjection ? 'ON' : 'EXIT', state.activeProjection ? 100 : 20);
    showToast(state.activeProjection ? `Launching ${label}` : `Exited ${label}`, 'info');
  } else if (id === 'app' || id === 'setup' || id === 'media' || id === 'radio' || id === 'phone' || id === 'sound') {
    if (id === 'app' && state.model === 'rcd340') {
      await sendCommand('OPEN_VIEW', { view: 'APP' });
      showToast('Sent APP view command (RCD 340+ feature).', 'info');
    } else {
      state.view = id;
      await sendCommand('OPEN_VIEW', { view: id.toUpperCase() });
    }
    showOsd('VIEW', id.toUpperCase(), 100);
  }

  renderModel();
  renderScreen();
  updateStatusBar();
  renderQuickRemote();
}

async function runUsbViaMediaMacro() {
  playTactileClick('button', state.clickFx);
  triggerHaptic(18, state.clickFx);
  if (!state.power) {
    state.power = true;
    renderPowerState();
  }
  state.view = 'media';
  renderModel();
  renderScreen();
  await sendCommand('OPEN_VIEW', { view: 'MEDIA', step: 1, macro: 'media_to_usb' });
  showOsd('MACRO', 'MEDIA → USB', 50);
  setTimeout(async () => {
    state.mediaSource = 'USB';
    const match = DEMO_TRACKS.findIndex((t) => t.source === 'USB');
    if (match >= 0) { state.trackIndex = match; state.trackPos = 0; }
    await sendCommand('SOURCE_SELECT', { source: 'USB', step: 2, macro: 'media_to_usb' });
    showOsd('SOURCE', 'USB', 100);
    showToast('Sent MEDIA → USB fallback sequence.', 'ok');
    updateStatusBar();
    renderScreen();
    renderQuickRemote();
  }, 450);
}

// ---------- Capabilities ----------
function renderCapabilities() {
  const caps = detectCapabilities();
  const items = [
    { label: 'Web Bluetooth', ok: caps.webBluetooth },
    { label: 'Web Serial (USB)', ok: caps.webSerial },
    { label: 'WebUSB', ok: caps.webUsb },
    { label: 'WebSocket (Wi-Fi)', ok: caps.webSocket },
    { label: 'Secure Context', ok: caps.isSecureContext },
  ];
  el.capRow.innerHTML = items
    .map((c) => `<span class="cap-chip ${c.ok ? 'yes' : 'no'}">${c.ok ? '✓' : '✕'} ${c.label}</span>`)
    .join('');
}

// ---------- Clock ----------
function updateClock() {
  const now = new Date();
  const txt = now.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit' });
  el.screenClock.textContent = txt;
  el.standbyClock.textContent = txt;
}
updateClock();
setInterval(updateClock, 15000);

// ---------- Model & Faceplate Buttons ----------
function renderModel() {
  const cfg = MODEL_CONFIG[state.model];
  document.querySelectorAll('.seg-btn[data-model]').forEach((b) => {
    const active = b.dataset.model === state.model;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  });

  el.modelSubtitle.textContent = cfg.subtitle;
  el.partNumberLabel.textContent = cfg.partNumber;
  el.screenModelTag.textContent = state.model === 'rcd340_plus' ? 'RCD 340+' : 'RCD 340';

  // Ensure current view exists for the selected model
  if (state.model === 'rcd340' && state.view === 'app') state.view = 'car';
  if (state.model === 'rcd340_plus' && state.view === 'car') state.view = 'app';

  const makeButtons = (list) =>
    list
      .map(
        (b) =>
          `<button type="button" class="hard-btn ${state.view === b.view ? 'active' : ''}" data-view="${b.view}">${b.label}</button>`
      )
      .join('');

  el.leftBtnStack.innerHTML = makeButtons(cfg.leftButtons);
  el.rightBtnStack.innerHTML = makeButtons(cfg.rightButtons);

  document.querySelectorAll('.hard-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      playTactileClick('button', state.clickFx);
      triggerHaptic(12, state.clickFx);
      if (!state.power) {
        state.power = true;
        renderPowerState();
      }
      state.view = btn.dataset.view;
      sendCommand('OPEN_VIEW', { view: state.view.toUpperCase() });
      renderModel();
      renderScreen();
    });
  });
}

function renderPowerState() {
  el.headunit.dataset.power = state.power ? 'on' : 'off';
  el.standbyOverlay.hidden = state.power;
  updateStatusBar();
}

function applyBacklight() {
  el.body.dataset.backlight = state.backlight;
  el.backlightLabel.textContent = state.backlight === 'red' ? 'VW Red' : 'Ice White';
}

function applyBrightness() {
  const dim = Math.max(0, Math.min(0.65, (100 - state.brightness) / 110));
  document.documentElement.style.setProperty('--scr-dim', String(dim));
}

function updateStatusBar() {
  el.sbMute.hidden = !state.muted;
  el.sbMute.classList.toggle('mute-active', state.muted);
  el.mfswMuteBtn.classList.toggle('active', state.muted);
  el.mfswPlayBtn.innerHTML = state.playing ? '<span>❚❚</span>' : '<span>►❚❚</span>';

  el.portSd.classList.toggle('active', state.view === 'media' && state.mediaSource === 'SD');
  el.portAux.classList.toggle('active', state.view === 'media' && state.mediaSource === 'AUX');
  el.portUsb.classList.toggle('active', state.view === 'media' && state.mediaSource === 'USB');

  if (el.qrVolReadout) el.qrVolReadout.textContent = state.muted ? 'MUTE' : String(state.volume);
  if (el.qrMuteBtn) el.qrMuteBtn.classList.toggle('active', state.muted);
  if (el.qrPlayBtn) el.qrPlayBtn.innerHTML = state.playing ? '❚❚' : '►❚❚';
  if (el.qrPowerBtn) el.qrPowerBtn.classList.toggle('power-off', !state.power);
}

function updateKnobVisuals() {
  const volDeg = -135 + (state.volume / 30) * 270;
  el.volDial.style.transform = `rotate(${volDeg}deg)`;
  el.volKnob.setAttribute('aria-valuenow', String(state.volume));
  el.tuneDial.style.transform = `rotate(${state.tuneAngle}deg)`;
}

function setVolume(nextVal, emit = true) {
  const clamped = Math.max(0, Math.min(30, Math.round(nextVal)));
  if (clamped === state.volume && emit) return;
  state.volume = clamped;
  if (state.muted && clamped > 0) state.muted = false;
  updateKnobVisuals();
  updateStatusBar();
  showOsd('VOL', String(state.volume), (state.volume / 30) * 100);
  if (emit) sendCommand('VOLUME_SET', { value: state.volume });
}

function toggleMute() {
  playTactileClick('button', state.clickFx);
  triggerHaptic(10, state.clickFx);
  state.muted = !state.muted;
  updateStatusBar();
  showOsd(state.muted ? 'MUTED' : 'UNMUTE', state.muted ? '0' : String(state.volume), state.muted ? 0 : (state.volume / 30) * 100);
  sendCommand('MUTE_TOGGLE', { muted: state.muted });
}

function togglePower() {
  playTactileClick('power', state.clickFx);
  triggerHaptic(18, state.clickFx);
  state.power = !state.power;
  renderPowerState();
  sendCommand('POWER_TOGGLE', { power: state.power });
}

function findMatchingStationName(band, freq) {
  const list = state.presets[band] || [];
  const hit = list.find((p) => Math.abs(p.freq - freq) < (band === 'FM' ? 0.05 : 2));
  return hit ? hit.name : band === 'FM' ? 'FM Stereo' : 'AM Mono';
}

function stepTune(dir) {
  playTactileClick('knob', state.clickFx);
  triggerHaptic(8, state.clickFx);
  state.tuneAngle += dir * 24;
  updateKnobVisuals();

  if (!state.power) return;

  if (state.view === 'radio') {
    if (state.band === 'FM') {
      state.fmFreq = Number(Math.max(87.5, Math.min(108.0, state.fmFreq + dir * 0.2)).toFixed(1));
      state.stationName = findMatchingStationName('FM', state.fmFreq);
      sendCommand('RADIO_TUNE', { band: 'FM', freq: state.fmFreq });
    } else {
      state.amFreq = Math.max(531, Math.min(1602, state.amFreq + dir * 9));
      state.stationName = findMatchingStationName('AM', state.amFreq);
      sendCommand('RADIO_TUNE', { band: 'AM', freq: state.amFreq });
    }
    renderScreen();
  } else {
    changeTrack(dir);
  }
}

function seekRadio(dir) {
  const list = state.presets[state.band];
  const cur = state.band === 'FM' ? state.fmFreq : state.amFreq;
  const idx = list.findIndex((p) => Math.abs(p.freq - cur) < (state.band === 'FM' ? 0.15 : 3));
  const nextIdx = idx === -1 ? (dir > 0 ? 0 : list.length - 1) : (idx + dir + list.length) % list.length;
  const p = list[nextIdx];
  if (state.band === 'FM') state.fmFreq = p.freq;
  else state.amFreq = p.freq;
  state.stationName = p.name;
  sendCommand(dir > 0 ? 'SEEK_NEXT' : 'SEEK_PREV', { band: state.band, freq: p.freq });
  showOsd('SEEK', state.band === 'FM' ? `${p.freq.toFixed(1)}` : `${p.freq}`, 100);
  renderScreen();
}

function changeTrack(dir) {
  if (state.shuffle && dir > 0) {
    state.trackIndex = (state.trackIndex + 1 + Math.floor(Math.random() * (DEMO_TRACKS.length - 1))) % DEMO_TRACKS.length;
  } else {
    state.trackIndex = (state.trackIndex + dir + DEMO_TRACKS.length) % DEMO_TRACKS.length;
  }
  state.trackPos = 0;
  state.mediaSource = DEMO_TRACKS[state.trackIndex].source;
  sendCommand(dir > 0 ? 'SEEK_NEXT' : 'SEEK_PREV', { track: DEMO_TRACKS[state.trackIndex].title });
  updateStatusBar();
  updateMediaSession();
  if (state.view === 'media') renderScreen();
}

function togglePlayPause() {
  playTactileClick('button', state.clickFx);
  triggerHaptic(10, state.clickFx);
  state.playing = !state.playing;
  sendCommand('MEDIA_PLAY_PAUSE', { playing: state.playing });
  updateStatusBar();
  updateMediaSession();
  showOsd('MEDIA', state.playing ? 'PLAY' : 'PAUSE', state.playing ? 100 : 20);
  if (state.view === 'media') renderScreen();
}

function updateMediaSession() {
  if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
  const t = DEMO_TRACKS[state.trackIndex];
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: t.title,
      artist: t.artist,
      album: t.album,
    });
    navigator.mediaSession.playbackState = state.playing ? 'playing' : 'paused';
  } catch {
    // Ignore restricted environments
  }
}

// Simulated playback & call timers
setInterval(() => {
  if (state.power && state.playing) {
    const track = DEMO_TRACKS[state.trackIndex];
    if (track.duration > 0) {
      state.trackPos += 1;
      if (state.trackPos >= track.duration) {
        if (state.repeat) state.trackPos = 0;
        else changeTrack(1);
      }
      if (state.view === 'media') {
        const range = document.getElementById('mediaSeekRange');
        const cur = document.getElementById('mediaCurTime');
        if (range) range.value = String(state.trackPos);
        if (cur) cur.textContent = formatTime(state.trackPos);
      }
    }
  }

  if (state.inCall) {
    state.callSeconds += 1;
    const callTimerEl = document.getElementById('callTimerEl');
    if (callTimerEl) callTimerEl.textContent = formatTime(state.callSeconds);
  }
}, 1000);

// ---------- Rotary Knob Pointer Drag + Wheel ----------
function bindRotaryKnob(knobEl, onStep) {
  let dragging = false;
  let lastY = 0;
  let acc = 0;

  knobEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.knob-center')) return;
    dragging = true;
    lastY = e.clientY;
    acc = 0;
    knobEl.setPointerCapture(e.pointerId);
  });

  knobEl.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dy = lastY - e.clientY;
    lastY = e.clientY;
    acc += dy;
    if (Math.abs(acc) >= 12) {
      const steps = Math.trunc(acc / 12);
      acc -= steps * 12;
      onStep(steps);
    }
  });

  const endDrag = () => { dragging = false; };
  knobEl.addEventListener('pointerup', endDrag);
  knobEl.addEventListener('pointercancel', endDrag);

  knobEl.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      onStep(e.deltaY < 0 ? 1 : -1);
    },
    { passive: false }
  );
}

bindRotaryKnob(el.volKnob, (steps) => {
  playTactileClick('knob', state.clickFx);
  setVolume(state.volume + steps);
});

bindRotaryKnob(el.tuneKnob, (steps) => {
  const dir = steps >= 0 ? 1 : -1;
  for (let i = 0; i < Math.min(3, Math.abs(steps)); i++) stepTune(dir);
});

// ---------- Screen Views Renderer ----------
function renderScreen() {
  switch (state.view) {
    case 'radio': renderRadioView(); break;
    case 'media': renderMediaView(); break;
    case 'phone': renderPhoneView(); break;
    case 'app': renderAppView(); break;
    case 'sound': renderSoundView(); break;
    case 'setup': renderSetupView(); break;
    case 'car': renderCarView(); break;
    default: renderRadioView();
  }
}

function renderRadioView() {
  const isFm = state.band === 'FM';
  const freq = isFm ? state.fmFreq.toFixed(1) : String(state.amFreq);
  const presets = state.presets[state.band];
  const min = isFm ? 87.5 : 531;
  const max = isFm ? 108.0 : 1602;
  const step = isFm ? 0.1 : 9;
  const curNum = isFm ? state.fmFreq : state.amFreq;

  el.screenBody.innerHTML = `
    <div class="radio-top">
      <div class="band-toggle">
        <button type="button" class="band-btn ${isFm ? 'active' : ''}" data-band="FM">FM</button>
        <button type="button" class="band-btn ${!isFm ? 'active' : ''}" data-band="AM">AM</button>
      </div>
      <div class="signal-bars" title="Signal Strength">
        <span class="on" style="height:5px"></span>
        <span class="on" style="height:8px"></span>
        <span class="on" style="height:11px"></span>
        <span class="on" style="height:14px"></span>
        <span class="${isFm ? 'on' : ''}" style="height:16px"></span>
      </div>
    </div>

    <div class="radio-display">
      <div class="radio-rds">${escapeHtml(state.stationName)}</div>
      <div class="radio-freq-row">
        <span class="radio-freq">${freq}</span>
        <span class="radio-unit">${isFm ? 'MHz' : 'kHz'}</span>
      </div>
      <div class="radio-scale">
        <input type="range" id="radioRange" min="${min}" max="${max}" step="${step}" value="${curNum}" aria-label="Radio frequency slider" />
      </div>
      <div class="radio-seek-row">
        <button type="button" class="scr-btn" id="seekPrevBtn">◄ SEEK</button>
        <button type="button" class="scr-btn ${state.savingPreset ? 'primary' : ''}" id="storePresetBtn">${state.savingPreset ? 'Tap P1–P6…' : 'STORE'}</button>
        <button type="button" class="scr-btn" id="seekNextBtn">SEEK ►</button>
      </div>
    </div>

    <div class="preset-grid">
      ${presets
        .map((p) => {
          const active = Math.abs(p.freq - curNum) < (isFm ? 0.08 : 2);
          return `<button type="button" class="preset-slot ${active ? 'active' : ''}" data-slot="${p.slot}">
            <span class="p-num">P${p.slot}</span>
            <span class="p-freq">${isFm ? p.freq.toFixed(1) : p.freq}</span>
          </button>`;
        })
        .join('')}
    </div>
  `;

  el.screenBody.querySelectorAll('.band-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      playTactileClick('button', state.clickFx);
      state.band = btn.dataset.band;
      state.savingPreset = false;
      const f = state.band === 'FM' ? state.fmFreq : state.amFreq;
      state.stationName = findMatchingStationName(state.band, f);
      sendCommand('RADIO_BAND', { band: state.band, freq: f });
      renderRadioView();
    });
  });

  document.getElementById('radioRange').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    if (state.band === 'FM') state.fmFreq = Number(val.toFixed(1));
    else state.amFreq = Math.round(val);
    state.stationName = findMatchingStationName(state.band, val);
    el.screenBody.querySelector('.radio-freq').textContent = state.band === 'FM' ? state.fmFreq.toFixed(1) : String(state.amFreq);
    el.screenBody.querySelector('.radio-rds').textContent = state.stationName;
  });

  document.getElementById('radioRange').addEventListener('change', () => {
    sendCommand('RADIO_TUNE', { band: state.band, freq: state.band === 'FM' ? state.fmFreq : state.amFreq });
  });

  document.getElementById('seekPrevBtn').addEventListener('click', () => { playTactileClick('button', state.clickFx); seekRadio(-1); });
  document.getElementById('seekNextBtn').addEventListener('click', () => { playTactileClick('button', state.clickFx); seekRadio(1); });
  document.getElementById('storePresetBtn').addEventListener('click', () => {
    playTactileClick('button', state.clickFx);
    state.savingPreset = !state.savingPreset;
    renderRadioView();
  });

  el.screenBody.querySelectorAll('.preset-slot').forEach((slotBtn) => {
    slotBtn.addEventListener('click', () => {
      playTactileClick('button', state.clickFx);
      const slot = Number(slotBtn.dataset.slot);
      const list = state.presets[state.band];
      const idx = list.findIndex((p) => p.slot === slot);
      if (state.savingPreset && idx >= 0) {
        const f = state.band === 'FM' ? state.fmFreq : state.amFreq;
        list[idx] = { slot, freq: f, name: `${state.band} ${f}` };
        state.savingPreset = false;
        savePersisted();
        showToast(`Saved ${state.band === 'FM' ? f.toFixed(1) + ' MHz' : f + ' kHz'} to P${slot}`, 'ok');
        sendCommand('RADIO_PRESET_SAVE', { band: state.band, slot, freq: f });
      } else if (idx >= 0) {
        if (state.band === 'FM') state.fmFreq = list[idx].freq;
        else state.amFreq = list[idx].freq;
        state.stationName = list[idx].name;
        sendCommand('RADIO_PRESET_RECALL', { band: state.band, slot, freq: list[idx].freq });
      }
      renderRadioView();
    });
  });
}

function renderMediaView() {
  const sources = ['BT AUDIO', 'USB', 'SD', 'AUX'];
  const track = DEMO_TRACKS[state.trackIndex];
  const maxDur = track.duration || 1;

  el.screenBody.innerHTML = `
    <div class="source-tabs">
      ${sources
        .map((s) => `<button type="button" class="src-tab ${state.mediaSource === s ? 'active' : ''}" data-src="${s}">${s}</button>`)
        .join('')}
    </div>

    <div class="media-main">
      <div class="album-art ${state.playing ? 'playing' : ''}" aria-hidden="true">
        <span class="eq-bar"></span>
        <span class="eq-bar"></span>
        <span class="eq-bar"></span>
        <span class="eq-bar"></span>
        <span class="eq-bar"></span>
      </div>
      <div class="media-info">
        <span class="media-source-tag">${state.mediaSource} · ${state.playing ? 'PLAYING' : 'PAUSED'}</span>
        <div class="media-title">${escapeHtml(track.title)}</div>
        <div class="media-artist">${escapeHtml(track.artist)}</div>
        <div class="media-album">${escapeHtml(track.album)}</div>
        <div class="media-progress">
          <input type="range" id="mediaSeekRange" min="0" max="${maxDur}" value="${track.duration ? state.trackPos : 0}" ${track.duration ? '' : 'disabled'} />
          <div class="media-times">
            <span id="mediaCurTime">${track.duration ? formatTime(state.trackPos) : 'LIVE'}</span>
            <span>${track.duration ? formatTime(track.duration) : 'LINE-IN'}</span>
          </div>
        </div>
      </div>
    </div>

    <div class="media-controls">
      <button type="button" class="scr-btn ${state.shuffle ? 'active' : ''}" id="shuffleBtn" title="Shuffle">SHUF</button>
      <button type="button" class="scr-btn" id="mediaPrevBtn" title="Previous Track">◄◄</button>
      <button type="button" class="scr-btn primary" id="mediaPlayBtn">${state.playing ? '❚❚ PAUSE' : '► PLAY'}</button>
      <button type="button" class="scr-btn" id="mediaNextBtn" title="Next Track">►►</button>
      <button type="button" class="scr-btn ${state.repeat ? 'active' : ''}" id="repeatBtn" title="Repeat">RPT</button>
    </div>
  `;

  el.screenBody.querySelectorAll('.src-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      playTactileClick('button', state.clickFx);
      state.mediaSource = tab.dataset.src;
      const match = DEMO_TRACKS.findIndex((t) => t.source === state.mediaSource);
      if (match >= 0) {
        state.trackIndex = match;
        state.trackPos = 0;
      }
      sendCommand('SOURCE_SELECT', { source: state.mediaSource });
      updateStatusBar();
      renderMediaView();
    });
  });

  const seek = document.getElementById('mediaSeekRange');
  if (seek) {
    seek.addEventListener('input', (e) => {
      state.trackPos = Number(e.target.value);
      const cur = document.getElementById('mediaCurTime');
      if (cur) cur.textContent = formatTime(state.trackPos);
    });
  }

  document.getElementById('mediaPlayBtn').addEventListener('click', togglePlayPause);
  document.getElementById('mediaPrevBtn').addEventListener('click', () => { playTactileClick('button', state.clickFx); changeTrack(-1); });
  document.getElementById('mediaNextBtn').addEventListener('click', () => { playTactileClick('button', state.clickFx); changeTrack(1); });
  document.getElementById('shuffleBtn').addEventListener('click', () => {
    playTactileClick('button', state.clickFx);
    state.shuffle = !state.shuffle;
    sendCommand('MEDIA_SHUFFLE', { enabled: state.shuffle });
    renderMediaView();
  });
  document.getElementById('repeatBtn').addEventListener('click', () => {
    playTactileClick('button', state.clickFx);
    state.repeat = !state.repeat;
    sendCommand('MEDIA_REPEAT', { enabled: state.repeat });
    renderMediaView();
  });
}

function renderPhoneView() {
  const keys = ['1','2','3','4','5','6','7','8','9','*','0','#'];
  el.screenBody.innerHTML = `
    <div class="phone-grid">
      <div class="phone-panel">
        <div class="dial-display">
          <span id="dialDisplayText">${state.inCall ? `CALL: ${escapeHtml(state.callTarget)}` : (escapeHtml(state.dialNumber) || 'Enter number')}</span>
          ${state.inCall ? `<span id="callTimerEl" style="color:#4ade80">${formatTime(state.callSeconds)}</span>` : '<button type="button" class="mini-btn" id="dialBackBtn">⌫</button>'}
        </div>
        <div class="keypad">
          ${keys.map((k) => `<button type="button" class="key-btn" data-key="${k}">${k}</button>`).join('')}
        </div>
        <button type="button" class="scr-btn ${state.inCall ? 'danger' : 'success'}" id="callActionBtn">
          ${state.inCall ? 'END CALL' : 'CALL'}
        </button>
      </div>

      <div class="phone-panel">
        <div class="setup-k" style="font-size:0.72rem;color:var(--muted);font-weight:700;">RECENT CALLS</div>
        <div class="recent-list">
          ${RECENT_CALLS.map(
            (c) => `<button type="button" class="recent-item" data-call-name="${escapeHtml(c.name)}" data-call-num="${escapeHtml(c.number)}">
              <div>
                <div class="recent-name">${escapeHtml(c.name)}</div>
                <div class="recent-num">${escapeHtml(c.number)}</div>
              </div>
              <span class="recent-time">${c.time}</span>
            </button>`
          ).join('')}
        </div>
      </div>
    </div>
  `;

  el.screenBody.querySelectorAll('.key-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      playTactileClick('button', state.clickFx);
      if (state.dialNumber.length < 16) {
        state.dialNumber += btn.dataset.key;
        const d = document.getElementById('dialDisplayText');
        if (d && !state.inCall) d.textContent = state.dialNumber;
      }
    });
  });

  const backBtn = document.getElementById('dialBackBtn');
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      state.dialNumber = state.dialNumber.slice(0, -1);
      document.getElementById('dialDisplayText').textContent = state.dialNumber || 'Enter number';
    });
  }

  document.getElementById('callActionBtn').addEventListener('click', () => {
    playTactileClick('button', state.clickFx);
    if (state.inCall) {
      state.inCall = false;
      state.callSeconds = 0;
      sendCommand('PHONE_END', {});
    } else {
      state.callTarget = state.dialNumber || 'Home';
      state.inCall = true;
      state.callSeconds = 0;
      sendCommand('PHONE_DIAL', { number: state.callTarget });
    }
    renderPhoneView();
  });

  el.screenBody.querySelectorAll('.recent-item').forEach((item) => {
    item.addEventListener('click', () => {
      playTactileClick('button', state.clickFx);
      state.callTarget = item.dataset.callName;
      state.dialNumber = item.dataset.callNum;
      state.inCall = true;
      state.callSeconds = 0;
      sendCommand('PHONE_DIAL', { name: state.callTarget, number: state.dialNumber });
      renderPhoneView();
    });
  });
}

function renderAppView() {
  const apps = [
    { id: 'carplay', code: 'CP', name: 'Apple CarPlay', sub: 'USB / Wireless Dongle' },
    { id: 'aauto', code: 'AA', name: 'Android Auto', sub: 'USB / Wireless Dongle' },
    { id: 'mirror', code: 'ML', name: 'MirrorLink', sub: 'Smartphone Projection' },
  ];

  el.screenBody.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;">
      <span style="font-size:0.78rem;font-weight:700;color:#cbd5e1;">APP-CONNECT</span>
      <span style="font-size:0.7rem;color:var(--muted);">${state.activeProjection ? 'Session Active' : 'Connect smartphone via USB or adapter'}</span>
    </div>
    <div class="app-grid">
      ${apps
        .map(
          (a) => `<button type="button" class="app-tile ${state.activeProjection === a.id ? 'active' : ''}" data-app="${a.id}">
            <span class="app-badge ${a.id}">${a.code}</span>
            <span class="app-tile-name">${a.name}</span>
            <span class="app-tile-sub">${state.activeProjection === a.id ? 'ACTIVE · Tap to exit' : a.sub}</span>
          </button>`
        )
        .join('')}
    </div>
  `;

  el.screenBody.querySelectorAll('.app-tile').forEach((tile) => {
    tile.addEventListener('click', () => {
      playTactileClick('button', state.clickFx);
      const id = tile.dataset.app;
      state.activeProjection = state.activeProjection === id ? null : id;
      sendCommand('APP_CONNECT', { mode: state.activeProjection || 'exit' });
      showToast(state.activeProjection ? `Launching ${tile.querySelector('.app-tile-name').textContent}` : 'Returned to VW HMI', 'info');
      renderAppView();
    });
  });
}

function renderSoundView() {
  const s = state.sound;
  const dotLeft = 50 + (s.balance / 10) * 42;
  const dotTop = 50 - (s.fader / 10) * 42;

  el.screenBody.innerHTML = `
    <div class="sound-grid">
      <div class="sound-card">
        <div class="eq-pills">
          ${Object.entries(EQ_PRESETS)
            .map(([k, v]) => `<button type="button" class="eq-pill ${s.preset === k ? 'active' : ''}" data-eq="${k}">${v.label}</button>`)
            .join('')}
        </div>
        <div class="slider-row">
          <span>Bass</span>
          <input type="range" id="bassSlider" min="-9" max="9" value="${s.bass}" />
          <span class="slider-val" id="bassVal">${s.bass > 0 ? '+' + s.bass : s.bass}</span>
        </div>
        <div class="slider-row">
          <span>Mid</span>
          <input type="range" id="midSlider" min="-9" max="9" value="${s.mid}" />
          <span class="slider-val" id="midVal">${s.mid > 0 ? '+' + s.mid : s.mid}</span>
        </div>
        <div class="slider-row">
          <span>Treble</span>
          <input type="range" id="trebleSlider" min="-9" max="9" value="${s.treble}" />
          <span class="slider-val" id="trebleVal">${s.treble > 0 ? '+' + s.treble : s.treble}</span>
        </div>
        <div style="display:flex;gap:8px;margin-top:auto;">
          <button type="button" class="scr-btn ${s.loudness ? 'primary' : ''}" id="loudBtn" style="flex:1">Loudness: ${s.loudness ? 'ON' : 'OFF'}</button>
          <button type="button" class="scr-btn ${s.gala ? 'primary' : ''}" id="galaBtn" style="flex:1">GALA: ${s.gala ? 'ON' : 'OFF'}</button>
        </div>
      </div>

      <div class="sound-card">
        <div style="display:flex;justify-content:space-between;font-size:0.7rem;color:var(--muted);">
          <span>BALANCE / FADER</span>
          <button type="button" class="mini-btn" id="centerSoundBtn">Center</button>
        </div>
        <div class="fader-pad" id="faderPad">
          <span class="fader-label f">F</span>
          <span class="fader-label r">R</span>
          <span class="fader-label l">L</span>
          <span class="fader-label ri">R</span>
          <span class="fader-dot" id="faderDot" style="left:${dotLeft}%;top:${dotTop}%"></span>
        </div>
      </div>
    </div>
  `;

  el.screenBody.querySelectorAll('.eq-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      playTactileClick('button', state.clickFx);
      const p = EQ_PRESETS[pill.dataset.eq];
      state.sound.preset = pill.dataset.eq;
      state.sound.bass = p.bass;
      state.sound.mid = p.mid;
      state.sound.treble = p.treble;
      savePersisted();
      sendCommand('EQ_PRESET', { preset: state.sound.preset, bass: p.bass, mid: p.mid, treble: p.treble });
      renderSoundView();
    });
  });

  const bindTone = (id, key, valId) => {
    const input = document.getElementById(id);
    input.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      state.sound[key] = v;
      state.sound.preset = 'custom';
      document.getElementById(valId).textContent = v > 0 ? `+${v}` : String(v);
    });
    input.addEventListener('change', () => {
      savePersisted();
      sendCommand('SOUND_TONE', { [key]: state.sound[key] });
    });
  };
  bindTone('bassSlider', 'bass', 'bassVal');
  bindTone('midSlider', 'mid', 'midVal');
  bindTone('trebleSlider', 'treble', 'trebleVal');

  document.getElementById('loudBtn').addEventListener('click', () => {
    state.sound.loudness = !state.sound.loudness;
    savePersisted();
    sendCommand('SOUND_LOUDNESS', { enabled: state.sound.loudness });
    renderSoundView();
  });

  document.getElementById('galaBtn').addEventListener('click', () => {
    state.sound.gala = !state.sound.gala;
    savePersisted();
    sendCommand('SOUND_GALA', { enabled: state.sound.gala });
    renderSoundView();
  });

  document.getElementById('centerSoundBtn').addEventListener('click', () => {
    state.sound.balance = 0;
    state.sound.fader = 0;
    savePersisted();
    sendCommand('SOUND_STAGE', { balance: 0, fader: 0 });
    renderSoundView();
  });

  const pad = document.getElementById('faderPad');
  const dot = document.getElementById('faderDot');
  let padDrag = false;
  const updatePad = (e) => {
    const r = pad.getBoundingClientRect();
    const nx = Math.max(0.08, Math.min(0.92, (e.clientX - r.left) / r.width));
    const ny = Math.max(0.08, Math.min(0.92, (e.clientY - r.top) / r.height));
    state.sound.balance = Math.round(((nx - 0.5) / 0.42) * 10);
    state.sound.fader = Math.round(((0.5 - ny) / 0.42) * 10);
    dot.style.left = `${nx * 100}%`;
    dot.style.top = `${ny * 100}%`;
  };
  pad.addEventListener('pointerdown', (e) => {
    padDrag = true;
    pad.setPointerCapture(e.pointerId);
    updatePad(e);
  });
  pad.addEventListener('pointermove', (e) => { if (padDrag) updatePad(e); });
  pad.addEventListener('pointerup', () => {
    if (!padDrag) return;
    padDrag = false;
    savePersisted();
    sendCommand('SOUND_STAGE', { balance: state.sound.balance, fader: state.sound.fader });
  });
}

function renderSetupView() {
  const cfg = MODEL_CONFIG[state.model];
  el.screenBody.innerHTML = `
    <div class="setup-grid">
      <div class="setup-row">
        <label for="screenBrightRange">Screen Brightness (${state.brightness}%)</label>
        <input type="range" id="screenBrightRange" min="35" max="100" value="${state.brightness}" style="accent-color:#38bdf8" />
      </div>
      <div class="setup-row">
        <span class="setup-k">Button Backlight</span>
        <button type="button" class="scr-btn primary" id="scrBacklightBtn">${state.backlight === 'red' ? 'VW Signature Red' : 'Ice White'}</button>
      </div>
      <div class="setup-row">
        <span class="setup-k">Hardware Part No.</span>
        <span class="setup-v">${cfg.partNumber}</span>
      </div>
      <div class="setup-row">
        <span class="setup-k">Software / BT Name</span>
        <span class="setup-v">SW 5536 · VW BT 7842</span>
      </div>
      <div class="setup-row">
        <span class="setup-k">Bridge Transport</span>
        <button type="button" class="scr-btn" id="scrOpenBridgeBtn">Configure BT / Wi-Fi / USB</button>
      </div>
      <div class="setup-row">
        <span class="setup-k">System Reset</span>
        <button type="button" class="scr-btn danger" id="scrResetBtn">Factory Reset</button>
      </div>
    </div>
  `;

  document.getElementById('screenBrightRange').addEventListener('input', (e) => {
    state.brightness = Number(e.target.value);
    applyBrightness();
    e.target.previousElementSibling.textContent = `Screen Brightness (${state.brightness}%)`;
  });
  document.getElementById('screenBrightRange').addEventListener('change', () => {
    savePersisted();
    sendCommand('DISPLAY_BRIGHTNESS', { value: state.brightness });
  });

  document.getElementById('scrBacklightBtn').addEventListener('click', () => {
    state.backlight = state.backlight === 'red' ? 'white' : 'red';
    applyBacklight();
    savePersisted();
    renderSetupView();
  });

  document.getElementById('scrOpenBridgeBtn').addEventListener('click', () => openModal('wifi'));

  document.getElementById('scrResetBtn').addEventListener('click', () => {
    state.presets = structuredClone(RADIO_PRESETS);
    state.volume = 14;
    state.brightness = 92;
    state.sound = { preset: 'flat', bass: 0, mid: 0, treble: 0, balance: 0, fader: 0, loudness: true, gala: true };
    applyBrightness();
    updateKnobVisuals();
    savePersisted();
    sendCommand('FACTORY_RESET', {});
    showToast('Settings reset to VW defaults.', 'info');
    renderSetupView();
  });
}

function renderCarView() {
  el.screenBody.innerHTML = `
    <div class="car-grid">
      <div class="ops-visual">
        <svg viewBox="0 0 140 190" width="120" aria-label="Optical Parking System diagram">
          ${state.opsActive ? `
            <path d="M40 24 Q70 8 100 24" fill="none" stroke="#facc15" stroke-width="5" stroke-linecap="round" opacity="0.85"/>
            <path d="M32 16 Q70 -2 108 16" fill="none" stroke="#22c55e" stroke-width="4" stroke-linecap="round" opacity="0.7"/>
            <path d="M40 164 Q70 180 100 164" fill="none" stroke="#f97316" stroke-width="5" stroke-linecap="round" opacity="0.9"/>
            <path d="M32 173 Q70 192 108 173" fill="none" stroke="#ef4444" stroke-width="4" stroke-linecap="round" opacity="0.7"/>
          ` : ''}
          <rect x="38" y="34" width="64" height="122" rx="20" fill="#1e293b" stroke="#64748b" stroke-width="2.5"/>
          <rect x="46" y="54" width="48" height="24" rx="6" fill="#0f172a" stroke="#38bdf8" stroke-width="1" opacity="0.8"/>
          <rect x="46" y="114" width="48" height="22" rx="6" fill="#0f172a" stroke="#38bdf8" stroke-width="1" opacity="0.8"/>
          <rect x="32" y="52" width="6" height="20" rx="2" fill="#475569"/>
          <rect x="102" y="52" width="6" height="20" rx="2" fill="#475569"/>
          <rect x="32" y="118" width="6" height="20" rx="2" fill="#475569"/>
          <rect x="102" y="118" width="6" height="20" rx="2" fill="#475569"/>
        </svg>
      </div>
      <div style="display:flex;flex-direction:column;gap:10px;">
        <div class="car-stats">
          <div class="stat-box"><div class="k">BATTERY</div><div class="v">12.6 V</div></div>
          <div class="stat-box"><div class="k">COOLANT</div><div class="v">90 °C</div></div>
          <div class="stat-box"><div class="k">FUEL RANGE</div><div class="v">460 km</div></div>
          <div class="stat-box"><div class="k">CAN LINK</div><div class="v" style="color:${connManager.activeType ? '#4ade80' : '#7dd3fc'}">${connManager.activeType ? 'LIVE' : 'DEMO'}</div></div>
        </div>
        <button type="button" class="scr-btn ${state.opsActive ? 'primary' : ''}" id="toggleOpsBtn">
          OPS Park Sensors: ${state.opsActive ? 'ON' : 'OFF'}
        </button>
      </div>
    </div>
  `;

  document.getElementById('toggleOpsBtn').addEventListener('click', () => {
    state.opsActive = !state.opsActive;
    sendCommand('CAR_OPS_TOGGLE', { enabled: state.opsActive });
    renderCarView();
  });
}

// ---------- Modal Controls ----------
function syncModalInputs() {
  el.wifiModeSelect.value = state.bridge.wifiMode;
  el.wifiUrlInput.value = state.bridge.wifiUrl;
  el.wifiHttpInput.value = state.bridge.wifiHttpUrl;
  el.wifiAutoReconnectInput.checked = state.bridge.wifiAutoReconnect !== false;
  el.btServiceInput.value = state.bridge.btServiceUuid;
  el.btTxInput.value = state.bridge.btTxUuid;
  el.btRxInput.value = state.bridge.btRxUuid;
  el.usbModeSelect.value = state.bridge.usbMode;
  el.usbBaudSelect.value = String(state.bridge.usbBaudRate);
  if (el.shareUrlInput) el.shareUrlInput.value = window.location.href;

  el.wifiWsField.hidden = state.bridge.wifiMode !== 'ws';
  el.wifiHttpField.hidden = state.bridge.wifiMode !== 'http';
  el.usbBaudField.hidden = state.bridge.usbMode !== 'serial';
}

function readModalInputs() {
  state.bridge.wifiMode = el.wifiModeSelect.value;
  state.bridge.wifiUrl = el.wifiUrlInput.value.trim() || DEFAULT_BRIDGE_CONFIG.wifiUrl;
  state.bridge.wifiHttpUrl = el.wifiHttpInput.value.trim() || DEFAULT_BRIDGE_CONFIG.wifiHttpUrl;
  state.bridge.wifiAutoReconnect = !!el.wifiAutoReconnectInput.checked;
  state.bridge.btServiceUuid = el.btServiceInput.value.trim() || DEFAULT_BRIDGE_CONFIG.btServiceUuid;
  state.bridge.btTxUuid = el.btTxInput.value.trim() || DEFAULT_BRIDGE_CONFIG.btTxUuid;
  state.bridge.btRxUuid = el.btRxInput.value.trim() || DEFAULT_BRIDGE_CONFIG.btRxUuid;
  state.bridge.usbMode = el.usbModeSelect.value;
  state.bridge.usbBaudRate = Number(el.usbBaudSelect.value) || 115200;
  savePersisted();
  // Refresh idle subtitles
  for (const type of ['bt', 'wifi', 'usb']) {
    if (connManager.states[type].status === 'disconnected') {
      updateConnectionUi(type, connManager.states[type], connManager.activeType);
    }
  }
}

function openModal(tab = 'wifi') {
  syncModalInputs();
  switchModalTab(tab);
  el.bridgeModal.hidden = false;
}

function closeModal() {
  el.bridgeModal.hidden = true;
}

function switchModalTab(tab) {
  document.querySelectorAll('.modal-tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === tab));
  document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('active', p.dataset.pane === tab));
}

// ---------- Wire Events ----------
el.btnConnectBt.addEventListener('click', () => handleConnectToggle('bt'));
el.btnConnectWifi.addEventListener('click', () => handleConnectToggle('wifi'));
el.btnConnectUsb.addEventListener('click', () => handleConnectToggle('usb'));

document.querySelectorAll('.conn-cfg').forEach((btn) => {
  btn.addEventListener('click', () => openModal(btn.dataset.configTab));
});

el.openGuideBtn.addEventListener('click', () => openModal('guide'));
el.mobileAccessBtn.addEventListener('click', () => openModal('mobile'));
el.copyShareUrlBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(el.shareUrlInput.value);
    showToast('App URL copied!', 'ok');
  } catch {
    el.shareUrlInput.select();
    showToast('Copy the highlighted URL manually.', 'info');
  }
});
el.modalPingBtn.addEventListener('click', async () => {
  const res = await sendCommand('PING', { source: 'web-remote' });
  showToast(res.sent ? `Ping sent via ${res.transport}` : 'Simulator Mode — connect a bridge to ping.', res.sent ? 'ok' : 'info');
});

el.editBrokenBtn.addEventListener('click', () => {
  playTactileClick('button', state.clickFx);
  state.editingBroken = !state.editingBroken;
  renderQuickRemote();
});

document.querySelectorAll('.seg-btn[data-layout]').forEach((btn) => {
  btn.addEventListener('click', () => {
    playTactileClick('button', state.clickFx);
    state.layoutMode = btn.dataset.layout;
    savePersisted();
    applyLayoutMode();
  });
});

document.querySelectorAll('.qr-ctrl-btn[data-qact]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const act = btn.dataset.qact;
    if (act === 'vol-up') { playTactileClick('knob', state.clickFx); setVolume(state.volume + 1); }
    else if (act === 'vol-down') { playTactileClick('knob', state.clickFx); setVolume(state.volume - 1); }
    else if (act === 'mute') toggleMute();
    else if (act === 'power') togglePower();
    else if (act === 'usb-macro') runUsbViaMediaMacro();
    else if (act === 'prev') { playTactileClick('button', state.clickFx); state.view === 'radio' ? seekRadio(-1) : changeTrack(-1); }
    else if (act === 'next') { playTactileClick('button', state.clickFx); state.view === 'radio' ? seekRadio(1) : changeTrack(1); }
    else if (act === 'play-pause') togglePlayPause();
    else if (act === 'ok') {
      playTactileClick('button', state.clickFx);
      triggerHaptic(12, state.clickFx);
      sendCommand('OK_PRESS', { view: state.view.toUpperCase() });
      showOsd('KEY', 'OK', 100);
    } else if (act === 'back') {
      playTactileClick('button', state.clickFx);
      triggerHaptic(12, state.clickFx);
      sendCommand('NAV_BACK', { view: state.view.toUpperCase() });
      showOsd('KEY', 'BACK', 100);
    } else if (act === 'home') {
      playTactileClick('button', state.clickFx);
      triggerHaptic(12, state.clickFx);
      if (state.model === 'rcd340_plus') state.view = 'app';
      sendCommand('NAV_HOME', { view: state.view.toUpperCase() });
      showOsd('KEY', 'HOME', 100);
      renderModel();
      renderScreen();
      renderQuickRemote();
    } else if (act === 'menu-up') {
      playTactileClick('knob', state.clickFx);
      sendCommand('MENU_UP', { view: state.view.toUpperCase() });
      showOsd('NAV', 'UP', 100);
    } else if (act === 'menu-down') {
      playTactileClick('knob', state.clickFx);
      sendCommand('MENU_DOWN', { view: state.view.toUpperCase() });
      showOsd('NAV', 'DOWN', 100);
    } else if (act === 'voice') {
      playTactileClick('button', state.clickFx);
      sendCommand('VOICE_TRIGGER', {});
      showOsd('VOICE', 'LISTENING', 100);
    }
  });
});

el.closeModalBtn.addEventListener('click', closeModal);
el.bridgeModal.addEventListener('click', (e) => {
  if (e.target === el.bridgeModal) closeModal();
});

document.querySelectorAll('.modal-tab').forEach((tab) => {
  tab.addEventListener('click', () => switchModalTab(tab.dataset.tab));
});

el.wifiModeSelect.addEventListener('change', () => {
  el.wifiWsField.hidden = el.wifiModeSelect.value !== 'ws';
  el.wifiHttpField.hidden = el.wifiModeSelect.value !== 'http';
});

el.usbModeSelect.addEventListener('change', () => {
  el.usbBaudField.hidden = el.usbModeSelect.value !== 'serial';
});

const BLE_PRESET_MAP = {
  nordic: KNOWN_BLE_PROFILES[0],
  hm10: KNOWN_BLE_PROFILES[1],
  fff0: KNOWN_BLE_PROFILES[2],
  microchip: KNOWN_BLE_PROFILES[3],
};

el.btProfilePreset.addEventListener('change', () => {
  const chosen = BLE_PRESET_MAP[el.btProfilePreset.value];
  if (!chosen) return;
  el.btServiceInput.value = chosen.service;
  el.btTxInput.value = chosen.tx;
  el.btRxInput.value = chosen.rx;
});

document.querySelectorAll('[data-save-bridge]').forEach((btn) => {
  btn.addEventListener('click', () => {
    readModalInputs();
    showToast('Bridge settings saved.', 'ok');
  });
});

el.modalConnectWifi.addEventListener('click', async () => {
  readModalInputs();
  closeModal();
  await handleConnectToggle('wifi');
});
el.modalConnectBt.addEventListener('click', async () => {
  readModalInputs();
  closeModal();
  await handleConnectToggle('bt');
});
el.modalConnectUsb.addEventListener('click', async () => {
  readModalInputs();
  closeModal();
  await handleConnectToggle('usb');
});

// Header model & theme switches
document.querySelectorAll('.seg-btn[data-model]').forEach((btn) => {
  btn.addEventListener('click', () => {
    playTactileClick('button', state.clickFx);
    state.model = btn.dataset.model;
    savePersisted();
    sendCommand('MODEL_SELECT', { model: state.model });
    renderModel();
    renderScreen();
  });
});

el.backlightToggle.addEventListener('click', () => {
  playTactileClick('button', state.clickFx);
  state.backlight = state.backlight === 'red' ? 'white' : 'red';
  applyBacklight();
  savePersisted();
});

el.soundClickToggle.addEventListener('click', () => {
  state.clickFx = !state.clickFx;
  el.soundClickToggle.setAttribute('aria-pressed', String(state.clickFx));
  savePersisted();
  if (state.clickFx) playTactileClick('button', true);
});

// Knobs & push buttons
el.powerBtn.addEventListener('click', togglePower);
el.standbyWakeBtn.addEventListener('click', togglePower);
el.volDownBtn.addEventListener('click', () => { playTactileClick('knob', state.clickFx); setVolume(state.volume - 1); });
el.volUpBtn.addEventListener('click', () => { playTactileClick('knob', state.clickFx); setVolume(state.volume + 1); });
el.tunePrevBtn.addEventListener('click', () => stepTune(-1));
el.tuneNextBtn.addEventListener('click', () => stepTune(1));
el.okBtn.addEventListener('click', () => {
  playTactileClick('button', state.clickFx);
  triggerHaptic(12, state.clickFx);
  if (state.view === 'radio') seekRadio(1);
  else if (state.view === 'media') togglePlayPause();
  else sendCommand('OK_PRESS', { view: state.view });
});

// Bottom port strip quick selectors
document.querySelectorAll('.hw-port-btn[data-media-src]').forEach((btn) => {
  btn.addEventListener('click', () => {
    playTactileClick('button', state.clickFx);
    if (!state.power) {
      state.power = true;
      renderPowerState();
    }
    state.view = 'media';
    state.mediaSource = btn.dataset.mediaSrc;
    sendCommand('SOURCE_SELECT', { source: state.mediaSource });
    renderModel();
    renderScreen();
    updateStatusBar();
  });
});

// MFSW Quick Bar
document.querySelectorAll('.mfsw-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const action = btn.dataset.action;
    if (action === 'vol-up') { playTactileClick('knob', state.clickFx); setVolume(state.volume + 1); }
    else if (action === 'vol-down') { playTactileClick('knob', state.clickFx); setVolume(state.volume - 1); }
    else if (action === 'mute') toggleMute();
    else if (action === 'play-pause') togglePlayPause();
    else if (action === 'prev') { state.view === 'radio' ? seekRadio(-1) : changeTrack(-1); }
    else if (action === 'next') { state.view === 'radio' ? seekRadio(1) : changeTrack(1); }
    else if (action === 'voice') {
      playTactileClick('button', state.clickFx);
      sendCommand('VOICE_TRIGGER', {});
      showOsd('VOICE', 'LISTENING', 100);
    } else if (action === 'mode') {
      playTactileClick('button', state.clickFx);
      const order = state.model === 'rcd340_plus' ? ['radio', 'media', 'phone', 'app'] : ['radio', 'media', 'phone', 'car'];
      const idx = order.indexOf(state.view);
      state.view = order[(idx + 1) % order.length];
      sendCommand('OPEN_VIEW', { view: state.view.toUpperCase() });
      renderModel();
      renderScreen();
    }
  });
});

// Diagnostics Console
el.consoleToggle.addEventListener('click', () => {
  const expanded = el.consoleToggle.getAttribute('aria-expanded') === 'true';
  el.consoleToggle.setAttribute('aria-expanded', String(!expanded));
  el.consoleBody.hidden = expanded;
});

el.clearLogBtn.addEventListener('click', () => {
  state.logs = [];
  el.logCount.textContent = '0';
  renderLogs();
});

el.copyLogBtn.addEventListener('click', async () => {
  const text = state.logs.map((l) => `${l.ts} [${l.channel}] ${l.message}`).join('\n');
  try {
    await navigator.clipboard.writeText(text || 'No logs yet.');
    showToast('Diagnostics log copied.', 'ok');
  } catch {
    showToast('Clipboard permission denied.', 'err');
  }
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
  if (!el.bridgeModal.hidden) {
    if (e.key === 'Escape') closeModal();
    return;
  }

  if (e.key === ' ') { e.preventDefault(); togglePlayPause(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); setVolume(state.volume + 1); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); setVolume(state.volume - 1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); state.view === 'radio' ? seekRadio(-1) : changeTrack(-1); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); state.view === 'radio' ? seekRadio(1) : changeTrack(1); }
  else if (e.key.toLowerCase() === 'm') toggleMute();
  else if (e.key.toLowerCase() === 'p') togglePower();
  else if (/^[1-6]$/.test(e.key) && state.view === 'radio') {
    const slot = Number(e.key);
    const preset = state.presets[state.band].find((p) => p.slot === slot);
    if (preset) {
      if (state.band === 'FM') state.fmFreq = preset.freq;
      else state.amFreq = preset.freq;
      state.stationName = preset.name;
      sendCommand('RADIO_PRESET_RECALL', { band: state.band, slot, freq: preset.freq });
      renderRadioView();
    }
  }
});

// ---------- Initial Render ----------
applyLayoutMode();
applyBacklight();
applyBrightness();
el.soundClickToggle.setAttribute('aria-pressed', String(state.clickFx));
updateConnectionUi('bt', connManager.states.bt, null);
updateConnectionUi('wifi', connManager.states.wifi, null);
updateConnectionUi('usb', connManager.states.usb, null);
renderCapabilities();
renderLogs();
renderModel();
renderPowerState();
renderScreen();
updateKnobVisuals();
updateStatusBar();
renderQuickRemote();
