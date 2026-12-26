# BLITZ 5 — Build Progress

## Stage Checklist
- [x] **Stage 1:** Project setup, TypeScript/Vite config, `GAME_SPEC.md`, `CREDITS.md`, `README.md`, MIT `LICENSE`.
- [x] **Stage 2:** Full playable core loop with all 5 micro-games (`SNAP!`, `DODGE!`, `FAKE?`, `LOCK!`, `HOLD!`), 3 lives, 60s Blitz Clock, escalating speed tiers, instant restart.
- [x] **Stage 3:** Game feel / juice pass — hitstop, screen shake, particle bursts, shockwaves, floating popups, radial flashes, Web Audio synth + tempo-reactive beat.
- [x] **Stage 4 (Art & Broadcast Overhaul):**
  - [x] Integrated Higgsfield `arena-bg.png` & looping `arena-loop.mp4` stadium stage with camera parallax & film grain.
  - [x] Replaced generic rounded UI with chamfered gunmetal esports broadcast HUD, angular typography (`Chakra Petch` / `Rajdhani`), SVG icons, and custom metallic crest.
  - [x] Upgraded all 5 micro-games (hex-drone targets, dual-afterburner interceptor & crackling barriers, contour war-room tactical radar map, brushed-titanium vault dial, hex pylon dome & orbital beams).
  - [ ] Optional: Re-download `title-emblem.png` as a real transparent PNG (the previous file was saved as HTML).
- [x] **Stage 5 (Real QR Phone Crowd Voting & Multiplayer Rooms):**
  - [x] Built `server/index.mjs` (HTTP + WebSocket server with LAN IP detection, anti-spam 1-vote-per-phone, profanity filter, and real persistent JSON leaderboard with zero hardcoded scores).
  - [x] Added editable player **CALLSIGN** input + randomizer + `localStorage` memory.
  - [x] Added **`60s` / `90s` / `120s`** match lengths (default `90s`, no Endless) + **`+4s` Tier bonus time**.
  - [x] Added **Synced-Seed Multiplayer Rooms** (`CREATE ROOM` / `JOIN ROOM` / QR invite / live race standings sidebar / room podium).
  - [x] Added leaderboard mode filter tabs (`ALL / 60s / 90s / 120s`) with clean empty state.
- [ ] **Stage 6 (Final Polish & Submission):**
  - [ ] Playtest with 5+ friends (phone voting + solo mode).
  - [ ] Make documented JetBrains WebStorm/Rider + Junie improvements for the **$1,000 Bonus AI Workflow Prize**.
  - [ ] Push to public GitHub repo under `VRAJ-710`.
  - [ ] Deploy (Render / Railway / Fly.io for WebSocket server, or Vercel for static solo demo).
  - [ ] Record 3-minute demo video showing live gameplay + real phone QR voting + JetBrains IDE workflow.
  - [ ] Submit to Devpost before **Jan 12, 2027 (11:00 AM PST / Jan 13, 12:30 AM IST)**.
