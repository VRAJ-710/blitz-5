# BLITZ 5 — Asset Drop-In Slots

The game runs 100% cleanly right now with procedural esports arena graphics and zero required images.
When you generate art with **Higgsfield** and polish/cut it out in **Krita**, save files into **this folder** using these exact names. The game detects them automatically (and gracefully falls back if any file isn't added yet).

| Filename | Recommended Size | Used For |
| --- | --- | --- |
| `arena-bg.png` | `1920x1080` PNG/WEBP | Optional subtle background behind the arena grid on Title & gameplay |
| `title-emblem.png` | `512x512` transparent PNG | Optional custom emblem/mascot shown above the **BLITZ 5** title |
| `logo-mark.png` | `256x256` transparent PNG | Small header mark in the top-left corner |

### Quick Krita Tips
1. Export as **PNG** with alpha transparency (for `title-emblem.png` and `logo-mark.png`).
2. Keep each image under **1.5 MB** so judges load the game instantaneously.
3. Match the game palette: midnight navy (`#0A1120`), electric sky blue (`#00AEEF`), crisp white (`#F5FAFF`), coral danger (`#FF4D6D`).
4. Record every generated/edited asset in `CREDITS.md`.
