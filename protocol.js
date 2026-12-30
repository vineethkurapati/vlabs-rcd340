/**
 * VW RCD 340 / RCD 340 Plus Remote Control Protocol & Presets
 *
 * Defines the JSON-line command format shared between this web app
 * and optional hardware bridges (ESP32 BLE / Wi-Fi WebSocket / USB Serial).
 *
 * Note: CAN frame entries below are illustrative PQ25/PQ35 infotainment
 * reference mappings for bridge firmware developers; verify against your
 * specific vehicle bus (100 kbps Komfort/Infotainment CAN) before transmitting.
 */

export const MODEL_CONFIG = {
  rcd340: {
    id: 'rcd340',
    label: 'RCD 340',
    partNumber: '6RD 035 187A',
    subtitle: 'MIB PQ · 6.5" TFT · BT / USB / SD / AUX',
    leftButtons: [
      { id: 'radio', label: 'RADIO', view: 'radio' },
      { id: 'media', label: 'MEDIA', view: 'media' },
      { id: 'phone', label: 'PHONE', view: 'phone' },
    ],
    rightButtons: [
      { id: 'setup', label: 'SETUP', view: 'setup' },
      { id: 'sound', label: 'SOUND', view: 'sound' },
      { id: 'car', label: 'CAR', view: 'car' },
    ],
  },
  rcd340_plus: {
    id: 'rcd340_plus',
    label: 'RCD 340 Plus',
    partNumber: '6RD 035 187B',
    subtitle: 'MIB PQ · App-Connect (CarPlay / Android Auto)',
    leftButtons: [
      { id: 'radio', label: 'RADIO', view: 'radio' },
      { id: 'media', label: 'MEDIA', view: 'media' },
      { id: 'phone', label: 'PHONE', view: 'phone' },
    ],
    rightButtons: [
      { id: 'app', label: 'APP', view: 'app' },
      { id: 'setup', label: 'SETUP', view: 'setup' },
      { id: 'sound', label: 'SOUND', view: 'sound' },
    ],
  },
};

export const RADIO_PRESETS = {
  FM: [
    { slot: 1, freq: 91.1, name: 'Radio City' },
    { slot: 2, freq: 93.5, name: 'Red FM' },
    { slot: 3, freq: 94.3, name: 'Radio One' },
    { slot: 4, freq: 98.3, name: 'Radio Mirchi' },
    { slot: 5, freq: 101.9, name: 'AIR Rainbow' },
    { slot: 6, freq: 104.0, name: 'Fever FM' },
  ],
  AM: [
    { slot: 1, freq: 639, name: 'AIR News' },
    { slot: 2, freq: 738, name: 'Metro AM' },
    { slot: 3, freq: 819, name: 'Classic Talk' },
    { slot: 4, freq: 1026, name: 'Highway AM' },
    { slot: 5, freq: 1188, name: 'Sports Radio' },
    { slot: 6, freq: 1440, name: 'Night Drive' },
  ],
};

export const DEMO_TRACKS = [
  { id: 1, title: 'Autobahn Midnight', artist: 'Kraftwerk Vibes', album: 'PQ Drive Vol. 1', duration: 242, source: 'BT AUDIO' },
  { id: 2, title: 'Wolfsburg Lights', artist: 'Night Cruise Club', album: 'German Engineering', duration: 198, source: 'BT AUDIO' },
  { id: 3, title: 'Monsoon Highway', artist: 'Deccan Beats', album: 'Open Road', duration: 264, source: 'USB' },
  { id: 4, title: 'Coastline 98.3', artist: 'Analog Horizon', album: 'Dashboard FM', duration: 215, source: 'SD' },
  { id: 5, title: 'External Line-In', artist: 'AUX 3.5mm Source', album: 'Direct Input', duration: 0, source: 'AUX' },
];

export const RECENT_CALLS = [
  { id: 1, name: 'Home', number: '+91 98201 00102', time: '09:42', type: 'incoming' },
  { id: 2, name: 'VW Service Center', number: '1800 102 0909', time: 'Yesterday', type: 'outgoing' },
  { id: 3, name: 'Arjun Mehta', number: '+91 98111 45210', time: 'Tue', type: 'missed' },
  { id: 4, name: 'Priya Nair', number: '+91 97400 88219', time: 'Mon', type: 'outgoing' },
];

export const EQ_PRESETS = {
  flat: { label: 'Flat', bass: 0, mid: 0, treble: 0 },
  rock: { label: 'Rock', bass: 4, mid: -1, treble: 3 },
  pop: { label: 'Pop', bass: 2, mid: 2, treble: 3 },
  vocal: { label: 'Vocal', bass: -2, mid: 4, treble: 1 },
  bass: { label: 'Bass+', bass: 6, mid: 0, treble: 1 },
};

/**
 * Reference MFSW (Multi-Function Steering Wheel) CAN frame notes.
 * Sent alongside the JSON command in the diagnostics log for developers
 * building ESP32 / MCP2515 CAN bridges.
 */
const CAN_REFERENCE = {
  POWER_TOGGLE: '0x5C1 [0x01 0x00] (Power)',
  VOLUME_UP: '0x5C1 [0x06 0x00] (Vol+)',
  VOLUME_DOWN: '0x5C1 [0x07 0x00] (Vol-)',
  VOLUME_SET: '0x5C1 [0x06/0x07] (Step Vol)',
  MUTE_TOGGLE: '0x5C1 [0x2B 0x00] (Mute)',
  SEEK_NEXT: '0x5C1 [0x02 0x00] (Next / Seek+)',
  SEEK_PREV: '0x5C1 [0x03 0x00] (Prev / Seek-)',
  MEDIA_PLAY_PAUSE: '0x5C1 [0x2A 0x00] (Play/Pause)',
  VOICE_TRIGGER: '0x5C1 [0x1A 0x00] (Voice / Siri / Asst)',
  PHONE_ANSWER: '0x5C1 [0x1C 0x00] (Phone)',
  SOURCE_SELECT: '0x5C1 [0x0B 0x00] (Mode / Source)',
  APP_CONNECT: 'HMI_REQ [App-Connect / CarPlay / AA]',
  OK_PRESS: '0x5C1 [0x04 0x00] (OK / Enter)',
  NAV_BACK: '0x5C1 [0x0D 0x00] (Back / Exit)',
  NAV_HOME: 'HMI_REQ [Home / Menu]',
  MENU_UP: '0x5C1 [0x22 0x00] (Menu Up)',
  MENU_DOWN: '0x5C1 [0x23 0x00] (Menu Down)',
  OPEN_VIEW: 'HMI_REQ [View Switch]',
  PING: 'BRIDGE_CTRL [Heartbeat]',
};

/**
 * Quick-access replacement buttons for broken stereo keys / touch zones.
 * `defaultBroken: true` highlights the user's reported non-working controls:
 * USB option, CarPlay, and Settings (SETUP). MEDIA works physically.
 */
export const QUICK_REMOTE_ACTIONS = [
  { id: 'usb', label: 'USB', sub: 'USB Media / Input', category: 'priority', icon: 'usb', defaultBroken: true },
  { id: 'carplay', label: 'CarPlay', sub: 'Apple CarPlay', category: 'priority', icon: 'carplay', defaultBroken: true },
  { id: 'setup', label: 'Settings', sub: 'SETUP Menu', category: 'priority', icon: 'setup', defaultBroken: true },
  { id: 'aauto', label: 'Android Auto', sub: 'App-Connect', category: 'secondary', icon: 'aauto', defaultBroken: false },
  { id: 'app', label: 'APP Menu', sub: 'Projection Hub', category: 'secondary', icon: 'app', defaultBroken: false },
  { id: 'media', label: 'Media', sub: 'Working Button', category: 'secondary', icon: 'media', defaultBroken: false, hardwareOk: true },
  { id: 'bt_audio', label: 'BT Audio', sub: 'Bluetooth Music', category: 'source', icon: 'bt', defaultBroken: false },
  { id: 'sd', label: 'SD Card', sub: 'Card Slot', category: 'source', icon: 'sd', defaultBroken: false },
  { id: 'aux', label: 'AUX', sub: '3.5mm Line-In', category: 'source', icon: 'aux', defaultBroken: false },
  { id: 'radio', label: 'Radio', sub: 'FM / AM Tuner', category: 'secondary', icon: 'radio', defaultBroken: false },
  { id: 'phone', label: 'Phone', sub: 'Calls & Dialer', category: 'secondary', icon: 'phone', defaultBroken: false },
  { id: 'sound', label: 'Sound / EQ', sub: 'Bass / Fader', category: 'secondary', icon: 'sound', defaultBroken: false },
];

export const DEFAULT_BROKEN_KEYS = ['usb', 'carplay', 'setup'];

export function createCommandPacket(cmd, payload = {}, model = 'rcd340_plus') {
  return {
    v: 1,
    cmd,
    model,
    ts: Date.now(),
    ...payload,
  };
}

export function getCanReference(cmd) {
  return CAN_REFERENCE[cmd] || 'BRIDGE_EXT [JSON Only]';
}

/**
 * Subtle tactile click sound synthesized with Web Audio API.
 * Safe no-op if audio context is unavailable or muted by user setting.
 */
let audioCtx = null;

export function playTactileClick(type = 'button', enabled = true) {
  if (!enabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    if (type === 'knob') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.025);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.03);
    } else if (type === 'power') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.09);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.035);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.045);
    }
  } catch {
    // Ignore audio errors on restricted devices
  }
}

export function triggerHaptic(ms = 12, enabled = true) {
  if (!enabled) return;
  try {
    if (typeof window !== 'undefined' && window.RCD340Android?.vibrate) {
      window.RCD340Android.vibrate(ms);
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // Ignore unsupported vibration API
  }
}
