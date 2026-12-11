# David Park — 60-Second Promo

An animated, high-energy promo video about David Park, built entirely in JavaScript (Canvas 2D + Web Audio), with the story drawn from his Claude build history.

- **`david-park-promo.html`**: open it in any browser and press **Play** (or Space). Includes a synthesized 120 BPM soundtrack, seek bar, and a **Record .webm** button.
- **`david-park-promo.mp4`**: pre-rendered 1080p/30fps video with audio, ready to share.
- **`tools/export-video.js`**: re-renders the MP4 frame-by-frame with Playwright + ffmpeg:
  `node tools/export-video.js /path/to/ffmpeg david-park-promo.mp4`

## Storyboard (60s)
| Time | Scene |
|---|---|
| 0–6s | **DAVID PARK**: Builder · Dreamer · Shipper |
| 6–12s | It started with one prompt: 25+ Claude sessions, 8+ apps, 5 repos, 67 days |
| 12–18s | **Pulse**: health tracking, Hearth, healthcare docs |
| 18–24s | **Raymore Connect**: community app |
| 24–30s | **Money Moves**: investing roadmap → financial app |
| 30–37s | **Omni Mission Control**: AI workforce, 60-sec lead response |
| 37–43s | **Totally Radimals!**: retro pixel fun |
| 43–49s | And he didn't stop: Sponsor Onboarding, Attest, Back Forty, Claude in Chrome… |
| 49–54s | DREAM IT. PROMPT IT. BUILD IT. SHIP IT. REPEAT. |
| 54–60s | Finale: *Build the future. One prompt at a time.* #KeepShipping |

---

## Away (household iPad phone)

A separate project lives in [`away/`](away/README.md): a shared kitchen iPad that rings for the household's calls while phones charge elsewhere.
