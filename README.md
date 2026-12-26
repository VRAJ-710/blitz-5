# BLITZ 5

A rapid-fire **5-second esports micro-game gauntlet** with **real QR phone crowd voting**, built for the **Cloud9 x JetBrains Hackathon** (*Category 3: Event Mini Game*).

## Quick Start (Full Game + Live QR Crowd Server)

```bash
npm install
npm run build
npm start
```

- **Big Screen / Game:** `http://localhost:8787/`
- **Phone Voting Controller:** Scan the **QR code** on the Title Screen (or open the LAN URL printed in your terminal, e.g. `http://192.168.x.x:8787/vote.html`).
- **No phones connected?** The game automatically falls back to **Simulated Crowd** so solo judges still experience live twist votes!

### Development Mode
Run the server and Vite dev server in two terminals (Vite proxies `/ws` and `/api` automatically):

```bash
npm run server
npm run dev
```

## Five Micro-Games
- **01 · SNAP!** — Lock onto armored hex-drone targets (hit during gold caliper ring for `CRIT!`).
- **02 · DODGE!** — Bank your twin-engine interceptor through emerald gates in crackling plasma barriers.
- **03 · FAKE?** — Mini tactical fog-of-war read: learn the squad habit (`RUSHER`, `FAKER`, `SPLITTER`), watch the seismic ping, call `ALPHA`, `BETA`, or `GAMMA` (`1 / 2 / 3`).
- **04 · LOCK!** — Fire inside the plasma arc on the brushed-titanium vault dial (`Space` / Click).
- **05 · HOLD!** — Charge the orbital pylon forcefield dome while artillery strikes slam around it.

## Crowd Difficulty Twists (Booth Crowd Mode)
Every 3 rounds, phones on the QR link (or Simulated Crowd) vote live on the next modifier:
- **SABOTAGE:** `HYPER` (+28% speed, 2× pts), `BLACKOUT` (spotlight only, 2.5× pts), `MIRROR` (inverted steering, 2× pts), `SWARM` (extra wave / tight zones, 2× pts).
- **HYPE:** `GOLDEN` (jackpot overdrive, 3× pts).
- **COMEBACK:** `SHIELD` (clear to restore +1 life).

## Controls
- **Mouse / Touch**, **WASD / Arrow Keys**, **Space / Enter**, **1–3** (sector calls / voting), **M** (mute audio).

## License
MIT — see [LICENSE](LICENSE).
