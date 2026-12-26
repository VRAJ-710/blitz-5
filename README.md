# BLITZ 5

A rapid-fire **5-second esports micro-game gauntlet** built for the **Cloud9 x JetBrains Hackathon** (*Category 3: Event Mini Game*).

Designed to be instantly readable on a noisy convention booth screen, thrilling solo for judges, and impossible to break even without venue Wi-Fi.

## Quick Start

```bash
npm install
npm run dev
```

Then open the local URL printed in your terminal (usually `http://localhost:5173`).

To build for production:

```bash
npm run build
npm run preview
```

## Controls
- **SNAP!:** Click / tap the 3 glowing targets (hit during the gold ring for `CRIT!`).
- **DODGE!:** Move with **Mouse / Touch**, **A/D**, or **Left/Right Arrows** through laser gaps.
- **FAKE?:** Watch the squad move into fog, then click a lane (`ALPHA`, `BETA`, `GAMMA`) or press **1 / 2 / 3**.
- **LOCK!:** Press **Space** or **Click / Tap** when the needle crosses the sky-blue target zone.
- **HOLD!:** Stay inside the moving beacon ring with **Mouse / Touch** or **WASD / Arrow Keys**.
- **Quick Shortcuts:** `Space` / `Enter` starts or restarts, `M` toggles audio.

## Project Structure

```text
src/
├── main.ts                 # Canvas bootstrap, UI overlays, input forwarding
├── styles.css              # Esports HUD & responsive screen styling
└── game/
    ├── types.ts            # Palette, state contracts, micro-game types
    ├── audio.ts            # Procedural Web Audio API SFX & tempo beat
    ├── effects.ts          # Hitstop, screen shake, particles, floating text
    ├── leaderboard.ts      # Auto-generated safe callsigns & localStorage scores
    ├── crowd.ts            # Crowd Twist voting (simulated now, QR-ready hook)
    ├── renderer.ts         # Arena grid, spotlights, asset loader, attract mode
    ├── engine.ts           # Main fixed-dt loop & state machine
    └── microgames/         # SNAP, DODGE, FAKE?, LOCK, HOLD
public/
└── assets/                 # Drop-in slots for Higgsfield / Krita art
```

## JetBrains Tooling Workflow
Open this project folder directly in **JetBrains WebStorm** or **JetBrains Rider** to inspect, debug, run npm scripts, and iterate with **Junie** / **JetBrains Air**. Document the specific edits and refactors made with JetBrains tools for the hackathon's **Bonus AI Workflow Prize**.

## Adding Higgsfield & Krita Art
See [public/assets/README.md](public/assets/README.md) for the exact filenames (`arena-bg.png`, `title-emblem.png`, `logo-mark.png`). The game automatically loads any asset present and falls back cleanly otherwise.

## License
MIT — see [LICENSE](LICENSE).
