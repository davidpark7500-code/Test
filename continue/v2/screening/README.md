# Screening files

| File | Use |
|---|---|
| **CONTINUE-an-8-bit-story-PROJECTOR-1080p.mp4** | **The final cut. Screen this.** Native 1920×1080 at 25 fps, built from the 4K (Topaz) clips, game text drawn natively at 1080p. |
| CONTINUE-projector-test-1080p.mp4 | 75-second venue check: framing (overscan), pixel mapping, near-black, motion, sound level. Run it on the real projector first. |
| CONTINUE-teaser-vertical-30s.mp4 | 30-second spoiler-free vertical teaser. |
| OUTDATED-4K-*.mp4 | Older 4K renders, missing the final fixes (graduation at 52, 2052 walk-up, "EVERY CALL BUT ONE", voice levels). Don't screen these. To make a current 4K master: `node tools/assemble-v2.js out.mp4 --4k`. |

**Projector playback:**
- Set the player output to exactly 1920×1080, at 50 Hz if available.
- Turn projector overscan off (Just Scan / Full / 1:1).
- Turn motion smoothing off.
- Set the volume on the finale.
