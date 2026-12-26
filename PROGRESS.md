# BLITZ 5 — Build Progress

## Stage Checklist
- [x] **Stage 1:** Project setup, TypeScript/Vite config, `GAME_SPEC.md`, `CREDITS.md`, `README.md`, MIT `LICENSE`, and `public/assets/` drop-in slots.
- [x] **Stage 2:** Full playable core loop with all 5 micro-games (`SNAP!`, `DODGE!`, `FAKE?`, `LOCK!`, `HOLD!`), 3 lives, 60s Blitz Clock, escalating speed tiers, instant restart, and Booth Crowd Mode.
- [x] **Stage 3:** Game feel / juice pass — hitstop, screen shake, shard/spark particles, shockwaves, floating popups, radial screen flashes, and tempo-reactive Web Audio API synth engine.
- [x] **Stage 4 (Part A — Code & UI):** Title screen with live attract canvas, safe auto-generated callsign leaderboard (`localStorage`), Booth Crowd twist vote simulator, Mute & Mode toggles, and graceful asset slots.
- [ ] **Stage 4 (Part B — Higgsfield + Krita Art Pass):** Generate `arena-bg.png`, `title-emblem.png`, and `logo-mark.png` in Higgsfield, touch up in Krita, drop into `public/assets/`, and log them in `CREDITS.md`.
- [ ] **Stage 5 (Optional):** Live QR phone voting via a small Node WebSocket server (plugs into `src/game/crowd.ts`), keeping automatic simulated fallback if no phones connect.
- [ ] **Stage 6:** Playtest with 5+ friends, polish balance/readability, deploy to Vercel/Netlify/Cloudflare Pages, record 3-minute demo video, and document JetBrains IDE + Junie workflow for Devpost submission.

## Ready for Next Checkpoint
Playtest the game right now in your browser! Once the gameplay feels fun and tuned, move on to **Stage 4 (Part B — Higgsfield + Krita art)**.
