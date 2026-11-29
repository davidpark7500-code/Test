---
name: 8bit-story
description: Start or continue an emotional short film in the "8-Bit Story" style (the look, cast, game-text HUD, sound and music system of CONTINUE? An 8-Bit Story). Use when the user wants a new video, teaser, scene or character in that style, or asks to reuse "our characters", "our design", "the 8-bit style" or "the CONTINUE look".
---

# 8-Bit Story

The kit lives in `kit/8bit-story/`. Before any generation, read these three files in full: they hold the approved prompt wording and every past note from the user.
- `kit/8bit-story/README.md`: pipeline and file layout
- `kit/8bit-story/STYLE-BIBLE.md`: look, prompt blocks, HUD, sound, music, delivery, QA checklist
- `kit/8bit-story/CHARACTERS.md`: cast descriptions and sheets

## Working rules

1. **New film:** copy `kit/8bit-story/template/` to `projects/<name>/`. Never edit the template or `continue/` in place.
2. **Images:**
   - Use `gpt_image_2_6` (16:9, quality high, 2k).
   - Attach `refs/style-anchor.png` first, then the sheet of every character in the shot, uploaded with `media_upload`, PUT, then `media_confirm`.
   - Use the STYLE-BIBLE prompt blocks verbatim; change only the bracketed parts.
   - Generate two takes, view both, and keep the better one.
3. **Motion:**
   - Use `magi_2` at 1080p with the MOTION prompt block, two takes.
   - Pick a take from a frame grid, not the first frame.
   - Check continuity against the previous and next shots (props, positions, screen directions, screens facing the right way, stray phones or hands).
4. **Show work early.** Send previews (frame grids, contact sheets, 1080p cuts) as soon as they exist; the user wants to see images before money is spent on motion.
5. **Audio:**
   - Use real recorded effects only (Higgsfield Epidemic Sound search and download) for physical sounds, quiet and synced to the frame.
   - Keep game sounds 8-bit.
   - No synthesized foley, no TTS acting, no child voices.
6. **Music:**
   - One ElevenLabs cue per act.
   - Measure key and tempo (librosa), pitch-shift to a key plan, and put entrances on the beat.
   - Crossfade or dip, never hard-stop.
   - Check loudness across every join.
7. **Assemble:** `node tools/assemble-v2.js <out.mp4> --project projects/<name> [--4k]`. Check the output with frame grids and audio RMS before sending.
8. **Save:** commit after each approved step. Large media goes in Git LFS (add the project's `clips4k/` and delivery masters to `.gitattributes`).
9. **Before calling anything final,** run the QA checklist in STYLE-BIBLE §7.
