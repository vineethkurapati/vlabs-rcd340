# VW RCD 340 / RCD 340 Plus — Web Remote Control

A responsive, zero-dependency web app that models the **Volkswagen RCD 340** (`6RD 035 187A`) and **RCD 340 Plus** (`6RD 035 187B`) infotainment units with visual **Bluetooth**, **Wi-Fi**, and **USB Cable** connection buttons, tactile rotary knobs, steering wheel (MFSW) quick controls, and live JSON/CAN bridge diagnostics.

## Features

- **Visual Connection Controls**:
  - **Bluetooth** — connects via **Web Bluetooth API (BLE GATT)** (defaults to the Nordic UART Service; customizable UUIDs in the settings gear).
  - **Wi-Fi** — connects via **WebSocket** (`ws://192.168.4.1:81`) or **HTTP POST** (`http://192.168.4.1/api/cmd`).
  - **USB Cable** — connects via **Web Serial API** (default `115200` baud) or optional **WebUSB API**.
  - Works immediately in **Simulator Mode** with no hardware attached.
- **Model Switcher**: Toggle between **RCD 340** (`CAR` OPS parking view) and **RCD 340 Plus** (`APP` App-Connect with Apple CarPlay / Android Auto / MirrorLink).
- **Authentic Controls**:
  - Dual knurled rotary knobs (**VOL / PWR** and **TUNE / OK**) supporting pointer drag, scroll wheel, and `−`/`+` step buttons.
  - VW signature red & ice-white LED backlight toggle, tactile Web Audio click FX, and mobile haptic vibration.
  - All screen views: **RADIO** (FM/AM, seek, 6 storable presets), **MEDIA** (BT Audio, USB, SD, AUX, animated EQ, scrub bar, shuffle/repeat), **PHONE** (dialer, call timer, recent calls), **APP**, **SOUND** (EQ presets, Bass/Mid/Treble, draggable 2D Balance/Fader pad, Loudness, GALA), **SETUP** (brightness, theme, reset), and **CAR** (OPS diagram & telemetry).
  - **MFSW Steering Wheel Bar** and keyboard shortcuts (`Space`, `↑`/`↓`, `←`/`→`, `M`, `P`, `1–6`).
- **Diagnostics Console**: Live TX/RX JSON log, browser API capability badges, copy/clear controls, and illustrative PQ25/PQ35 MFSW CAN frame references.

## Running Locally

Web Bluetooth, Web Serial, and WebUSB require a secure context (`http://localhost` or `https://`). Serve this folder locally:

```bash
cd /Users/vineethkurapati/.gemini/antigravity/scratch/vw-rcd340-remote
python3 -m http.server 8080
```

Then open `http://localhost:8080` in **Chrome** or **Edge** (on iOS, Web Bluetooth requires a BLE-capable browser like Bluefy).

## Important Hardware Reality Note

Stock **VW RCD 340 / RCD 340 Plus** units do **not** expose:
- Built-in Wi-Fi remote control,
- Web Bluetooth (BLE) remote APIs (they use Classic Bluetooth A2DP/HFP/AVRCP for audio/calls), or
- A documented USB remote-control API directly to web browsers (the front USB port expects drives, Apple CarPlay, Android Auto, or MirrorLink).

To control a real physical RCD 340 / RCD 340 Plus from this web app, connect any of the three transport buttons to a lightweight **bridge adapter** (e.g., an **ESP32 + CAN transceiver** connected to the vehicle's infotainment CAN bus) speaking the newline-delimited JSON protocol below.

## Bridge JSON Protocol (v1)

Commands sent from the web app (TX):

```json
{"v":1,"cmd":"VOLUME_SET","model":"rcd340_plus","ts":1735535000000,"value":18}
{"v":1,"cmd":"MUTE_TOGGLE","model":"rcd340_plus","ts":1735535001000,"muted":true}
{"v":1,"cmd":"SEEK_NEXT","model":"rcd340_plus","ts":1735535002000,"band":"FM","freq":101.9}
{"v":1,"cmd":"MEDIA_PLAY_PAUSE","model":"rcd340_plus","ts":1735535003000,"playing":true}
```

Optional status JSON returned by the bridge (RX) updates the UI live:

```json
{"volume":18,"muted":false,"power":true}
```

## File Structure

- `index.html` — layout, visual connection buttons, head unit faceplate, MFSW bar, modal, console
- `styles.css` — VW MIB-inspired dark theme, LED backlight themes, responsive styles
- `app.js` — reactive UI state, screen views, rotary knobs, shortcuts, persistence
- `transports.js` — Web Bluetooth, WebSocket/HTTP Wi-Fi, and Web Serial/WebUSB transport classes
- `protocol.js` — model definitions, command packet builder, CAN frame references, click FX
- `manifest.json` & `icon.svg` — PWA manifest and icon
