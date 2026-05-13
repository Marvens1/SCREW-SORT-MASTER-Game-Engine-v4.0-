# 🔩 SCREW & SORT MASTER — Game Engine v4.0
### Vision 2030 Edition

> A physics-powered, AI-adaptive 3D sorting game built with **Three.js**, **Cannon.js**, and **Web Audio API**.

![License](https://img.shields.io/badge/license-MIT-cyan)
![Version](https://img.shields.io/badge/version-4.0-ff0088)
![Three.js](https://img.shields.io/badge/Three.js-r134-00ffff)

---

## ✨ Features

### 🎮 Game Modes (Vision 2030)
| Mode | Gravity | Spawn rate | Bloom | Vibe |
|------|---------|-----------|-------|------|
| 🌿 ZEN | −4.5 | 3.6 s | 0.85 | Calm, meditative |
| ⚡ NORMAL | −9.0 | 2.4 s | 1.65 | Balanced |
| 🔥 ADRÉNALINE | −14 | 1.15 s | 2.30 | Chaos, high speed |

### 🧲 Magnetic Grabber
3D electromagnet cursor (copper coils, chrome poles, electric glow) that physically attracts nearby screws. Replaces the OS cursor entirely.

### 🔩 Chrome Screws
`MeshStandardMaterial` with `metalness: 0.93` + 7 stacked `TorusGeometry` thread rings for realistic spiral threads.

### 🔊 Web Audio API (zero MP3 files)
- **Metallic clink** — sine + triangle oscillators, pitch varies per color
- **Electric hover buzz** — sawtooth + square, throttled to ~5 Hz
- **Ambient drone** — 3-oscillator layer that rises in pitch & volume with combo
- AudioContext unlocked on first user gesture (browser autoplay policy)

### 🏙️ Background City Macro-Build
16 buildings in an arc behind the plate. Every 4 correct sorts activates the next building in the color of the sorted screw.

### 💡 Dynamic Environment Brightness
`toneMappingExposure` + fog density track the player's energy level — the world literally dims as you lose energy.

### 📱 Gyroscope Camera Tilt
`deviceorientation` events shift the camera ±1.8 world units for holographic parallax on mobile.

### 🌊 Liquid UI / Organic Motion
Buttons morph from a perfect pill to an asymmetric organic blob on hover using `cubic-bezier(0.34, 1.56, 0.64, 1)` spring curves.

### ✨ Sort-Box Flash
Each correct sort plays a metallic clink AND fires a per-color neon burst `@keyframes boxFlash` on the matching box.

---

## 🚀 Quick Start

### Option A — Static (no backend, full offline)
```bash
python3 -m http.server 8000
# Open http://localhost:8000
```

### Option B — Full backend (AI Game Master)
```bash
chmod +x setup.sh && ./setup.sh
export OPENROUTER_API_KEY=sk-or-xxxxxxxxxxxxxxxx
source .venv/bin/activate
python main.py
# Open http://localhost:8000
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| 3D Engine | Three.js r134 |
| Physics | Cannon.js 0.6.2 |
| Post-FX | UnrealBloomPass |
| Audio | Web Audio API (synthetic) |
| Backend | FastAPI + Uvicorn |
| AI | OpenRouter (GPT-3.5 / any model) |

---

## 📁 Project Structure

```
screw-sort-master/
├── index.html       # Game shell + HUD + overlays
├── game.js          # Engine v4.0 (Three.js + Cannon + Audio)
├── style.css        # Neon design system + Liquid UI
├── main.py          # FastAPI backend (AI, difficulty, energy)
├── requirements.txt # Python dependencies
├── setup.sh         # One-command environment setup
└── .gitignore
```

---

## 📜 License
MIT — use freely, credit appreciated.
