# BLITZ 5

A rapid-fire **5-second esports micro-game gauntlet** featuring **custom player callsigns**, **synced-seed multiplayer rooms**, **live QR phone crowd sabotage**, and a **real persistent leaderboard** — built for the **Cloud9 x JetBrains Hackathon** (*Category 3: Event Mini Game*).

## Quick Start

```bash
npm install
npm run build
npm start
```

- **Play Game:** `http://localhost:8787/`
- **Multiplayer Rooms:** Click **CREATE ROOM** to generate a 4-letter code + scannable QR code. Friends join from phones or laptops (or a second browser tab!) and race the **exact same micro-game sequence** live.
- **Crowd Voting Controller:** Scan the QR code on the Title Screen (or open `http://<YOUR-LAN-IP>:8787/vote.html`). With 0 phones connected, Simulated Crowd automatically steps in.

## Features
- **Editable Callsign + Booth Safety:** Players enter their own name (max 14 chars, remembered locally) or click `RANDOM ↻`, with a server-side profanity/sanitization filter for public screens.
- **Match Lengths:** Choose **`60s`**, **`90s`** *(default)*, or **`120s`** — plus **`+4s` clutch bonus time** each time you level up a Tier!
- **Synced-Seed Multiplayer Rooms:** Up to 16 players per room share the same deterministic micro-game seed with a **live racing scoreboard** sidebar and room podium.
- **Real Server Leaderboard:** Zero hardcoded scores! Saved to `server/data/leaderboard.json`, pushed live over WebSockets, validated server-side, with filter tabs (`ALL / 60s / 90s / 120s`).
- **5 Mechanical Micro-Games:** `SNAP!`, `DODGE!`, `FAKE?`, `LOCK!`, `HOLD!`.
- **Crowd Difficulty Twists:** `HYPER`, `BLACKOUT`, `MIRROR`, `SWARM`, `GOLDEN` (`3×`), `SHIELD` (`+1 life`).

## License
MIT — see [LICENSE](LICENSE).
