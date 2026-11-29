# 8-Bit Story kit

This kit holds everything that made *CONTINUE? An 8-Bit Story* look and sound the way it does, packaged to start a new film with the same characters, art style, game-text design, sound rules and pipeline.

| File | What it is |
|---|---|
| `STYLE-BIBLE.md` | The approved look, exact prompt wording, HUD design system, sound and music rules, delivery specs, and the QA checklist built from every note on CONTINUE |
| `CHARACTERS.md` | The cast, their exact descriptions, and how to add a new character in the same style |
| `refs/style-anchor.png` | The style reference. Attach it to every image generation. |
| `refs/characters/*.png` | Character sheets: protagonist (8/35/80), Dad, Maya (3/4/7/30), June |
| `refs/example-*.png` | Approved examples: a wide plate and an over-the-shoulder insert |
| `template/` | A working starter project: `film.html` (edit + game text + sound mix), `font.js`, the real recorded effects, example plates |

## Start a new film

1. **Copy the template:** `cp -r kit/8bit-story/template projects/<name>`
2. **Write the story beat sheet.** Use the story rules in STYLE-BIBLE §2: wordless except one voice, game frame, restrained emotion, bookends.
3. **Make the shot list.** For each shot, note the year, what we see, the characters, and whether it moves.
4. **Make the plates** (start images) with the prompt blocks in STYLE-BIBLE §1:
   - Attach `refs/style-anchor.png` plus the character sheets in the shot.
   - Save as `plates/<id>-<name>.png`.
   - Generate two takes and keep the better one.
5. **Make the clips** with `magi_2`: 1080p, 5 s (or 10–11 s for long beats). Save as `clips/<id>-<name>.mp4`.
6. **Edit in `film.html`:**
   - Fill `SHOTS`, `DLG`, `ACH`, `STAGES`, `YEARS`, `CASH`, `SCORE` and `FOLEY`.
   - Open the page in a browser to scrub (`?t=12.5` freezes a frame).
   - Shots without a clip yet fall back to their plate, so rough cuts work from day one.
7. **Make the score.** Write one ElevenLabs cue per act, then key-match, beat-align and place them with a copy of `tools/mkscore-v2.sh` (STYLE-BIBLE §5). Save the result as `audio/score.mp3`.
8. **Make a 1080p preview:**
   `node tools/assemble-v2.js out.mp4 --project projects/<name>`
9. **Make the 4K master:** Topaz-upscale every clip into `clips4k/` (same file names), then:
   `node tools/assemble-v2.js master.mp4 --project projects/<name> --4k`
10. **Run the QA checklist** (STYLE-BIBLE §7) on the preview before rendering 4K.

## Reference implementation

`continue/v2/` is the full film built with this kit. Use it as a worked example:
- **The edit:** `film.html`
- **Score placement:** `tools/mkscore-v2.sh`
- **Teaser builder:** `tools/teaser-vertical-30.js`

## Honest limits

- **Character consistency** comes from references plus exact wording, not guarantees. Expect to pick between takes, and fix continuity with the edit-a-plate prompt.
- **The sound effects** are Epidemic Sound recordings licensed through the Higgsfield account. Keep using them under that account's terms.
- **ElevenLabs Music** doesn't follow requested keys or tempos reliably, so always measure the cues before joining them.
