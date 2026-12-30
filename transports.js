/**
 * Real Browser Hardware Transports for VW RCD 340 / RCD 340 Plus Remote
 *
 * 1. BluetoothTransport — Web Bluetooth API (BLE GATT, Nordic UART Service by default)
 *    Note: Stock RCD 340 uses Classic BT (A2DP/AVRCP/HFP). Browsers can only connect
 *    to BLE peripherals (e.g., an ESP32 BLE-to-CAN bridge) via Web Bluetooth.
 * 2. WifiTransport      — WebSocket (ws://host:port) or HTTP POST (http://host/cmd)
 *    Note: For wireless CarPlay/Android Auto bridge boxes or ESP32 Wi-Fi CAN adapters.
 * 3. UsbTransport       — Web Serial API (default, e.g., ESP32/Arduino USB-CAN)
 *    with optional WebUSB mode for custom USB adapters.
 */

export const DEFAULT_BRIDGE_CONFIG = {
  btServiceUuid: '6e400001-b5a3-f393-e0a9-e50e24dcca9e', // Nordic UART Service
  btTxUuid: '6e400002-b5a3-f393-e0a9-e50e24dcca9e',      // Write to device
  btRxUuid: '6e400003-b5a3-f393-e0a9-e50e24dcca9e',      // Notify from device
  wifiMode: 'ws',                                         // 'ws' | 'http'
  wifiUrl: 'ws://192.168.4.1:81',
  wifiHttpUrl: 'http://192.168.4.1/api/cmd',
  wifiAutoReconnect: true,
  usbMode: 'serial',                                      // 'serial' | 'webusb'
  usbBaudRate: 115200,
};

// Common BLE UART bridge profiles auto-probed if the configured UUID isn't present
export const KNOWN_BLE_PROFILES = [
  {
    name: 'Nordic UART (ESP32 / nRF52)',
    service: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
    tx: '6e400002-b5a3-f393-e0a9-e50e24dcca9e',
    rx: '6e400003-b5a3-f393-e0a9-e50e24dcca9e',
  },
  {
    name: 'HM-10 / JDY-08 (0xFFE0)',
    service: '0000ffe0-0000-1000-8000-00805f9b34fb',
    tx: '0000ffe1-0000-1000-8000-00805f9b34fb',
    rx: '0000ffe1-0000-1000-8000-00805f9b34fb',
  },
  {
    name: 'Generic Serial (0xFFF0)',
    service: '0000fff0-0000-1000-8000-00805f9b34fb',
    tx: '0000fff2-0000-1000-8000-00805f9b34fb',
    rx: '0000fff1-0000-1000-8000-00805f9b34fb',
  },
  {
    name: 'Microchip Transparent UART',
    service: '49535343-fe7d-4ae5-8fa9-9fafd205e455',
    tx: '49535343-8841-43f4-a8d4-ecbe34729bb3',
    rx: '49535343-1e4d-4bd9-ba61-23c647249616',
  },
];

export function isNativeAndroid() {
  return typeof window !== 'undefined' && !!window.RCD340Android;
}

export function detectCapabilities() {
  if (isNativeAndroid()) {
    return {
      webBluetooth: true,
      webSerial: true,
      webUsb: true,
      webSocket: true,
      isSecureContext: true,
      nativeAndroid: true,
    };
  }
  return {
    webBluetooth: typeof navigator !== 'undefined' && 'bluetooth' in navigator,
    webSerial: typeof navigator !== 'undefined' && 'serial' in navigator,
    webUsb: typeof navigator !== 'undefined' && 'usb' in navigator,
    webSocket: typeof WebSocket !== 'undefined',
    mediaSession: typeof navigator !== 'undefined' && 'mediaSession' in navigator,
    isSecureContext: typeof window !== 'undefined' ? window.isSecureContext : false,
    nativeAndroid: false,
  };
}

class BluetoothTransport {
  constructor(onLog, onStatus, onRx) {
    this.onLog = onLog;
    this.onStatus = onStatus;
    this.onRx = onRx;
    this.device = null;
    this.server = null;
    this.txChar = null;
    this.rxChar = null;
    this.connected = false;
    this.decoder = new TextDecoder();
    this.encoder = new TextEncoder();
    this.rxBuffer = '';
  }

  async connect(config) {
    if (!('bluetooth' in navigator)) {
      throw new Error(
        'Web Bluetooth is not supported in this browser. Use Chrome/Edge/Bluefy over HTTPS or localhost, or use Demo Mode.'
      );
    }

    const serviceUuid = (config.btServiceUuid || DEFAULT_BRIDGE_CONFIG.btServiceUuid).trim().toLowerCase();
    const txUuid = (config.btTxUuid || DEFAULT_BRIDGE_CONFIG.btTxUuid).trim().toLowerCase();
    const rxUuid = (config.btRxUuid || DEFAULT_BRIDGE_CONFIG.btRxUuid).trim().toLowerCase();

    // Build deduplicated list of optional services so auto-detection works for ESP32, HM-10, generic BLE UART, etc.
    const optionalServices = Array.from(
      new Set([
        serviceUuid,
        ...KNOWN_BLE_PROFILES.map((p) => p.service),
        'generic_access',
        'device_information',
      ])
    );

    this.onStatus('connecting', 'Scanning BLE...');

    const device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices,
    });

    this.device = device;
    device.addEventListener('gattserverdisconnected', () => {
      this.connected = false;
      this.txChar = null;
      this.rxChar = null;
      this.onStatus('disconnected', 'Disconnected');
      this.onLog('sys', 'BT', `Bluetooth device "${device.name || 'Unknown'}" disconnected.`);
    });

    const devName = device.name || 'Unknown Device';
    this.onStatus('connecting', `Pairing ${devName}...`);
    this.server = await device.gatt.connect();

    // Build candidate profiles: user-configured first, then known BLE serial profiles
    const candidates = [
      { name: 'Configured UART', service: serviceUuid, tx: txUuid, rx: rxUuid },
      ...KNOWN_BLE_PROFILES.filter((p) => p.service !== serviceUuid),
    ];

    let matchedService = null;
    let matchedProfile = null;
    let txChar = null;
    let rxChar = null;

    for (const profile of candidates) {
      try {
        const svc = await this.server.getPrimaryService(profile.service);
        const chars = await svc.getCharacteristics();
        const foundTx =
          chars.find((c) => c.uuid.toLowerCase() === profile.tx) ||
          chars.find((c) => c.properties?.write || c.properties?.writeWithoutResponse);
        const foundRx =
          chars.find((c) => c.uuid.toLowerCase() === profile.rx) ||
          chars.find((c) => c.properties?.notify || c.properties?.indicate);

        if (foundTx) {
          matchedService = svc;
          matchedProfile = profile;
          txChar = foundTx;
          rxChar = foundRx || null;
          break;
        }
      } catch {
        // Service not present on this device; try the next known BLE bridge profile
      }
    }

    if (!matchedService || !txChar) {
      // Log any exposed services for troubleshooting before disconnecting cleanly
      let foundUuids = [];
      try {
        const allServices = await this.server.getPrimaryServices();
        foundUuids = allServices.map((s) => s.uuid);
      } catch {
        // Browser only returns services listed in optionalServices
      }
      if (device.gatt?.connected) {
        try { device.gatt.disconnect(); } catch { /* ignore */ }
      }
      const foundNote = foundUuids.length
        ? ` Found services: ${foundUuids.join(', ')}.`
        : ' No compatible BLE UART service was advertised.';
      this.onLog('sys', 'BT', `Device "${devName}" has no matching BLE bridge profile.${foundNote}`);
      throw new Error(
        `"${devName}" has no compatible BLE remote service (tried Nordic UART, HM-10 0xFFE0, Generic 0xFFF0, Microchip UART). ` +
          `Stock VW RCD 340 uses Classic Bluetooth audio (A2DP/HFP), not BLE remote commands — use your OS Bluetooth menu for audio, ` +
          `or connect an ESP32/HM-10 BLE bridge (you can also enter a custom UUID in Bluetooth Settings).`
      );
    }

    this.txChar = txChar;
    this.rxChar = rxChar;

    if (this.rxChar && (this.rxChar.properties?.notify || this.rxChar.properties?.indicate)) {
      try {
        await this.rxChar.startNotifications();
        this.rxChar.addEventListener('characteristicvaluechanged', (event) => {
          const chunk = this.decoder.decode(event.target.value);
          this.rxBuffer += chunk;
          const lines = this.rxBuffer.split(/\r?\n/);
          this.rxBuffer = lines.pop() || '';
          lines.filter(Boolean).forEach((line) => this.onRx('BT', line));
        });
      } catch {
        this.onLog('sys', 'BT', 'RX notify unavailable; TX-only mode active.');
      }
    } else {
      this.onLog('sys', 'BT', 'No notify characteristic on service; TX-only mode active.');
    }

    this.connected = true;
    const label = `${devName} (${matchedProfile.name.split(' ')[0]})`;
    this.onStatus('connected', label);
    this.onLog(
      'sys',
      'BT',
      `Connected to "${devName}" using ${matchedProfile.name} (service ${matchedService.uuid}).`
    );
    return { label };
  }

  async send(packet) {
    if (!this.connected || !this.txChar) {
      throw new Error('Bluetooth BLE TX characteristic is not connected.');
    }
    const line = JSON.stringify(packet) + '\n';
    const bytes = this.encoder.encode(line);
    // Chunk to 20-byte MTU-safe segments for broad BLE compatibility
    const chunkSize = 20;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const slice = bytes.slice(i, i + chunkSize);
      if (this.txChar.properties?.writeWithoutResponse) {
        await this.txChar.writeValueWithoutResponse(slice);
      } else {
        await this.txChar.writeValue(slice);
      }
    }
  }

  async disconnect() {
    if (this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
    }
    this.connected = false;
    this.txChar = null;
    this.rxChar = null;
    this.onStatus('disconnected', 'Disconnected');
  }
}

class WifiTransport {
  constructor(onLog, onStatus, onRx) {
    this.onLog = onLog;
    this.onStatus = onStatus;
    this.onRx = onRx;
    this.ws = null;
    this.mode = 'ws';
    this.httpUrl = DEFAULT_BRIDGE_CONFIG.wifiHttpUrl;
    this.connected = false;
    this.manualDisconnect = false;
    this.reconnectTimer = null;
    this.lastConfig = null;
  }

  async connect(config) {
    this.mode = config.wifiMode || 'ws';
    this.lastConfig = { ...config };
    this.manualDisconnect = false;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;

    if (this.mode === 'http') {
      const url = (config.wifiHttpUrl || DEFAULT_BRIDGE_CONFIG.wifiHttpUrl).trim();
      if (!/^https?:\/\//i.test(url)) {
        throw new Error('Wi-Fi HTTP URL must start with http:// or https://');
      }
      this.httpUrl = url;
      this.onStatus('connecting', 'Testing HTTP...');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ v: 1, cmd: 'PING', ts: Date.now() }),
          signal: controller.signal,
        });
        clearTimeout(timeout);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} from bridge endpoint.`);
        }
        this.connected = true;
        const host = new URL(url).host;
        this.onStatus('connected', host);
        this.onLog('sys', 'WIFI', `HTTP bridge verified at ${url}`);
        return { label: host };
      } catch (err) {
        clearTimeout(timeout);
        throw new Error(`Could not reach ${url} (${err.name === 'AbortError' ? 'timeout' : err.message}).`);
      }
    }

    // WebSocket mode
    const url = (config.wifiUrl || DEFAULT_BRIDGE_CONFIG.wifiUrl).trim();
    if (!/^wss?:\/\//i.test(url)) {
      throw new Error('Wi-Fi WebSocket URL must start with ws:// or wss://');
    }

    this.onStatus('connecting', 'Connecting WS...');

    return new Promise((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(url);
      this.ws = ws;

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try { ws.close(); } catch { /* ignore */ }
          reject(new Error(`WebSocket connection timed out (${url}). Check hotspot/AP and bridge IP.`));
        }
      }, 4500);

      ws.onopen = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.connected = true;
        let label = url;
        try { label = new URL(url).host; } catch { /* ignore */ }
        this.onStatus('connected', label);
        this.onLog('sys', 'WIFI', `WebSocket connected to ${url}`);
        resolve({ label });
      };

      ws.onmessage = (event) => {
        this.onRx('WIFI', String(event.data));
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error(`WebSocket failed to connect to ${url}. Ensure the ESP32/bridge is powered on and reachable.`));
        }
      };

      ws.onclose = () => {
        this.connected = false;
        this.onStatus('disconnected', 'Disconnected');
        if (settled) {
          this.onLog('sys', 'WIFI', `WebSocket closed (${url}).`);
          if (!this.manualDisconnect && this.lastConfig?.wifiAutoReconnect) {
            this.onStatus('connecting', 'Reconnecting...');
            this.onLog('sys', 'WIFI', 'Auto-reconnecting to Wi-Fi bridge in 3s...');
            this.reconnectTimer = setTimeout(() => {
              if (!this.manualDisconnect) {
                this.connect(this.lastConfig).catch((err) => {
                  this.onStatus('error', 'Reconnect failed');
                  this.onLog('err', 'WIFI', err.message);
                });
              }
            }, 3000);
          }
        }
      };
    });
  }

  async send(packet) {
    if (!this.connected) throw new Error('Wi-Fi bridge is not connected.');
    if (this.mode === 'http') {
      const res = await fetch(this.httpUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(packet),
      });
      if (!res.ok) throw new Error(`Wi-Fi HTTP POST failed: ${res.status}`);
      return;
    }
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('WebSocket is not open.');
    }
    this.ws.send(JSON.stringify(packet));
  }

  async disconnect() {
    this.manualDisconnect = true;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    if (this.ws) {
      try { this.ws.close(); } catch { /* ignore */ }
      this.ws = null;
    }
    this.connected = false;
    this.onStatus('disconnected', 'Disconnected');
  }
}

class UsbTransport {
  constructor(onLog, onStatus, onRx) {
    this.onLog = onLog;
    this.onStatus = onStatus;
    this.onRx = onRx;
    this.mode = 'serial';
    this.port = null;
    this.reader = null;
    this.writer = null;
    this.usbDevice = null;
    this.usbEndpointOut = 1;
    this.connected = false;
    this.encoder = new TextEncoder();
    this.decoder = new TextDecoder();
    this.keepReading = false;
  }

  async connect(config) {
    this.mode = config.usbMode || 'serial';

    if (this.mode === 'webusb') {
      if (!('usb' in navigator)) {
        throw new Error('WebUSB is not supported in this browser. Use Chrome or Edge over HTTPS/localhost.');
      }
      this.onStatus('connecting', 'Select USB...');
      const device = await navigator.usb.requestDevice({ filters: [] });
      await device.open();
      if (device.configuration === null) {
        await device.selectConfiguration(1);
      }
      const iface = device.configuration.interfaces[0];
      await device.claimInterface(iface.interfaceNumber);
      const outEp = iface.alternates[0].endpoints.find((e) => e.direction === 'out');
      if (outEp) this.usbEndpointOut = outEp.endpointNumber;
      this.usbDevice = device;
      this.connected = true;
      const label = device.productName || 'WebUSB Device';
      this.onStatus('connected', label);
      this.onLog('sys', 'USB', `Opened WebUSB device "${label}".`);
      return { label };
    }

    // Default: Web Serial API
    if (!('serial' in navigator)) {
      throw new Error('Web Serial is not supported in this browser. Use Chrome or Edge over HTTPS/localhost.');
    }

    const baudRate = Number(config.usbBaudRate) || 115200;
    this.onStatus('connecting', 'Select port...');
    const port = await navigator.serial.requestPort();
    await port.open({ baudRate });

    this.port = port;
    this.writer = port.writable.getWriter();
    this.connected = true;
    this.keepReading = true;

    const info = port.getInfo ? port.getInfo() : {};
    const label = info.usbProductId
      ? `USB ${info.usbVendorId?.toString(16).toUpperCase()}:${info.usbProductId.toString(16).toUpperCase()}`
      : `Serial ${baudRate}`;

    this.onStatus('connected', label);
    this.onLog('sys', 'USB', `Opened USB Serial port (${baudRate} baud).`);
    this._readLoop();
    return { label };
  }

  async _readLoop() {
    if (!this.port?.readable) return;
    let buffer = '';
    try {
      this.reader = this.port.readable.getReader();
      while (this.keepReading) {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (value) {
          buffer += this.decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || '';
          lines.filter(Boolean).forEach((line) => this.onRx('USB', line));
        }
      }
    } catch (err) {
      if (this.keepReading) {
        this.onLog('sys', 'USB', `Serial read ended: ${err.message}`);
      }
    } finally {
      if (this.reader) {
        try { this.reader.releaseLock(); } catch { /* ignore */ }
        this.reader = null;
      }
    }
  }

  async send(packet) {
    if (!this.connected) throw new Error('USB bridge is not connected.');
    const data = this.encoder.encode(JSON.stringify(packet) + '\n');
    if (this.mode === 'webusb') {
      await this.usbDevice.transferOut(this.usbEndpointOut, data);
      return;
    }
    if (!this.writer) throw new Error('USB Serial writer unavailable.');
    await this.writer.write(data);
  }

  async disconnect() {
    this.keepReading = false;
    try {
      if (this.reader) {
        await this.reader.cancel();
        this.reader.releaseLock();
        this.reader = null;
      }
    } catch { /* ignore */ }
    try {
      if (this.writer) {
        this.writer.releaseLock();
        this.writer = null;
      }
    } catch { /* ignore */ }
    try {
      if (this.port) {
        await this.port.close();
        this.port = null;
      }
    } catch { /* ignore */ }
    try {
      if (this.usbDevice) {
        await this.usbDevice.close();
        this.usbDevice = null;
      }
    } catch { /* ignore */ }
    this.connected = false;
    this.onStatus('disconnected', 'Disconnected');
  }
}

export class ConnectionManager {
  constructor({ onLog, onStatusChange, onRx }) {
    this.onLog = onLog;
    this.onStatusChange = onStatusChange;
    this.onRx = onRx;
    this.activeType = null; // 'bt' | 'wifi' | 'usb' | null
    this.states = {
      bt: { status: 'disconnected', detail: 'Not connected' },
      wifi: { status: 'disconnected', detail: 'Not connected' },
      usb: { status: 'disconnected', detail: 'Not connected' },
    };

    const makeStatusCb = (type) => (status, detail) => {
      this.states[type] = { status, detail };
      if (status === 'connected') this.activeType = type;
      if (status === 'disconnected' && this.activeType === type) this.activeType = null;
      this.onStatusChange(type, this.states[type], this.activeType);
    };

    this.transports = {
      bt: new BluetoothTransport(onLog, makeStatusCb('bt'), onRx),
      wifi: new WifiTransport(onLog, makeStatusCb('wifi'), onRx),
      usb: new UsbTransport(onLog, makeStatusCb('usb'), onRx),
    };

    // Hook native Android bridge callbacks when running inside the APK
    if (isNativeAndroid()) {
      window.__rcd340NativeEvent = (ev) => {
        if (!ev) return;
        if (ev.kind === 'status') {
          this.states[ev.type] = { status: ev.status, detail: ev.detail };
          if (ev.status === 'connected') this.activeType = ev.type;
          if (ev.status === 'disconnected' && this.activeType === ev.type) this.activeType = null;
          this.onStatusChange(ev.type, this.states[ev.type], this.activeType);
        } else if (ev.kind === 'log') {
          this.onLog(ev.tag, ev.channel, ev.message);
        } else if (ev.kind === 'rx') {
          this.onRx(ev.channel, ev.data);
        }
      };
    }
  }

  async connect(type, config) {
    // Disconnect any other active transport cleanly
    for (const key of Object.keys(this.transports)) {
      if (key !== type && this.states[key].status === 'connected') {
        await this.disconnect(key);
      }
    }

    if (isNativeAndroid()) {
      const api = window.RCD340Android;
      if (type === 'bt') {
        api.connectBluetooth(
          config.btServiceUuid || DEFAULT_BRIDGE_CONFIG.btServiceUuid,
          config.btTxUuid || DEFAULT_BRIDGE_CONFIG.btTxUuid,
          config.btRxUuid || DEFAULT_BRIDGE_CONFIG.btRxUuid
        );
        return { label: 'Native Bluetooth', pending: true };
      }
      if (type === 'wifi') {
        const mode = config.wifiMode || 'ws';
        const url = mode === 'http'
          ? (config.wifiHttpUrl || DEFAULT_BRIDGE_CONFIG.wifiHttpUrl)
          : (config.wifiUrl || DEFAULT_BRIDGE_CONFIG.wifiUrl);
        api.connectWifi(mode, url);
        return { label: 'Native Wi-Fi', pending: true };
      }
      if (type === 'usb') {
        api.connectUsb(Number(config.usbBaudRate) || 115200);
        return { label: 'Native USB OTG', pending: true };
      }
    }

    try {
      const res = await this.transports[type].connect(config);
      return res;
    } catch (err) {
      this.states[type] = { status: 'error', detail: err.message };
      this.onStatusChange(type, this.states[type], this.activeType);
      this.onLog('err', type.toUpperCase(), err.message);
      throw err;
    }
  }

  async disconnect(type) {
    const target = type || this.activeType;
    if (!target) return;
    if (isNativeAndroid()) {
      window.RCD340Android.disconnect(target);
      this.onLog('sys', target.toUpperCase(), `Disconnected ${target.toUpperCase()} link.`);
      return;
    }
    await this.transports[target].disconnect();
    this.onLog('sys', target.toUpperCase(), `Disconnected ${target.toUpperCase()} link.`);
  }

  async send(packet) {
    if (!this.activeType) {
      return { sent: false, transport: 'SIM' };
    }
    if (isNativeAndroid()) {
      window.RCD340Android.sendCommand(this.activeType, JSON.stringify(packet));
      return { sent: true, transport: this.activeType.toUpperCase() };
    }
    const transport = this.transports[this.activeType];
    try {
      await transport.send(packet);
      return { sent: true, transport: this.activeType.toUpperCase() };
    } catch (err) {
      this.onLog('err', this.activeType.toUpperCase(), `TX failed: ${err.message}`);
      return { sent: false, transport: this.activeType.toUpperCase(), error: err.message };
    }
  }
}
