# BLITZ 5 — Game Specification

**Category:** Cloud9 x JetBrains Hackathon — *Event Mini Game*  
**Pitch:** A rapid-fire 5-second esports micro-game gauntlet built for noisy convention booths and instant solo replays.

## Core Loop
- Players start with **3 lives** and a **60-second Blitz Clock**.
- Back-to-back **5-second micro-games** appear with a crisp 1-word telegraph (`SNAP!`, `DODGE!`, `FAKE?`, `LOCK!`, `HOLD!`).
- Every **3 rounds cleared**, speed rises by **+15%** (capped for fairness), the synth pulse speeds up, and in **Booth Crowd Mode** a quick Crowd Twist vote fires.
- Clearing rounds builds a **Combo Multiplier** (`x1` → `x5`) for massive scores.
- Instant `PLAY AGAIN` (`Space` / `R` / click) with safe auto-generated esports callsigns on the local leaderboard.

## The Five Micro-Games (Original Mechanics)
1. **SNAP!** — Flick/click 3 holographic target rings before the fuse runs out. Clicking during the gold peak ring scores a `CRIT!`.
2. **DODGE!** — Slide your chevron craft left/right (`A/D`, Arrows, Mouse, or Touch) through gaps in sweeping plasma laser walls. Grazing an edge triggers `CLOSE CALL!` bonus sparks.
3. **FAKE?** — Mini tactical fog-of-war read inspired by *Ghost Read*: watch enemy radar dots approach relays (`ALPHA`, `BETA`, `GAMMA`), then fog drops with clues tailored to the squad's habit (**RUSHER**, **FAKER**, or **SPLITTER**). Click or press `1/2/3` to call the real strike before the fog lifts.
4. **LOCK!** — Stop the spinning striker inside the glowing sky-blue arc with `Space` or Click/Tap. Higher tiers demand **2 consecutive locks**.
5. **HOLD!** — Stay inside a drifting beacon ring while coral shockwaves telegraph and slam outside it. Reach 100% charge before time runs out.

## Booth Crowd Mode (Simulated Now, QR-Ready)
Every 3 cleared rounds, two twists compete via live animated votes:
- **TURBO** — +20% speed, `2x` score
- **MIRROR** — reversed left/right steering on DODGE & HOLD
- **GLITCH** — scanline distortion across the arena
- **GOLDEN** — `3x` score multiplier!
- **PRECISION** — smaller targets/zones, `2x` score
- **RALLY** — clear the round to restore `+1` life!

Simulated fans vote in real time so solo judges feel the booth energy immediately. `src/game/crowd.ts` exposes a clean hook so a future WebSocket QR phone controller can inject live votes without changing game code.

## Visual & Audio Direction
- Palette: Midnight navy (`#0A1120`), deep slate (`#111B33`), electric sky blue (`#00AEEF`), ice cyan (`#7CE7FF`), crisp white (`#F5FAFF`), coral danger (`#FF4D6D`), mint success (`#2EF2A2`), gold peak (`#FFD166`).
- Game feel: hitstop freeze-frames, exponentially decaying screen shake, shard/spark particles, radial flash feedback, floating score popups, and a procedural Web Audio API sound engine with zero external downloads.
