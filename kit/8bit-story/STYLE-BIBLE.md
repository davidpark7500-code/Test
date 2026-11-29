# 8-Bit Story: style bible

This is the design system behind *CONTINUE? An 8-Bit Story*. It records every decision we tested and approved, so a new film starts from the finished look instead of from scratch.

AI models will not reproduce a character pixel-for-pixel from a description alone. Consistency comes from always attaching the reference images in `refs/` and reusing the exact prompt blocks below. Change the story, not the wording of the style blocks.

---

## 1. Look

**Style: "chunky low-res pixel art"** (option 3 of the three pixel levels we tested).
- Big, obvious square pixels, as if drawn at about 320×180 and scaled up nearest-neighbour.
- Limited palette of about 32 colours, with flat clean pixels.
- Cinematic light: golden hour, god rays, warm lamps, wet reflections at night.
- Characters are about 24 px tall in wide shots.

**Never use:**
- grid or scanline overlays
- dithering patterns
- a "Minecraft"/voxel look
- anime styling (big shiny eyes, chibi heads, blush marks)

**The style anchor** is `refs/style-anchor.png`. Attach it as the first image reference on every plate.

**Never re-pixelate video in post.** Downscaling to 384×216 and back made the film blurry. AI clips are used at native resolution. Only the game-text layer is drawn at 384×216 and scaled up nearest-neighbour.

### Prompt blocks (copy exactly)

**STYLE**, appended to every new plate:
> in EXACTLY the chunky low-resolution pixel-art style of the first reference image: big obvious square pixels as if drawn at low resolution and scaled up with nearest-neighbor, limited 32-color palette, flat clean pixels, no dithering pattern, no anti-aliasing, no scanlines, rich cinematic lighting. No text.

**NEW PLATE** (model `gpt_image_2_6`, 16:9, quality high, 2k). References: the style anchor, then the character sheet(s) in the shot.
> Cinematic [wide / medium / close-up] shot [STYLE]. [Year and place]. [What we see, in concrete nouns]. [Character] from the second reference ([hair, outfit for this age]) [action]. [Light]. No text.

**EDIT A PLATE** (fixing continuity). Reference: the plate itself.
> Edit this exact image and keep everything identical: same chunky pixel-art style, same composition, [list the key things that must not change]. Only change: [one change, stated physically]. Nothing else changes.

We used this to fix the parked car, remove phones from the audience, and turn the laptop the right way round. Always generate two takes and pick one.

**NEW ANGLE OF THE SAME SCENE** (inserts, over-the-shoulder shots):
> A new camera angle of this exact scene, in exactly the same chunky low-resolution pixel-art style and palette: [angle]. [What fills the frame]. Only that text on screen, no other text.

**MOTION** (model `magi_2`, 1080p, 5 s, or 10–11 s for long beats, no audio, 16:9). Start image: the plate.
> Keep the exact chunky pixel-art style, palette, characters and composition; [static camera / very slow push in toward X]. [What moves, step by step, in the order it happens]. [Emotional register]. No new characters, no new objects, no text, no morphing.

Always generate two takes, then pick one by checking frames, not just the first frame.

---

## 2. Story rules that made it land

- The film is **wordless except for one voice**: Dad's voicemail (ElevenLabs, preset "Grady"). Everything else is on-screen game text. TTS acting and child voices were rejected as unconvincing.
- **Emotion is restrained.** Characters tear up and press a hand to the heart; nobody sobs. Over-the-top crying was rejected.
- **The game frame does the work:**
  - stages
  - achievements, including "ACHIEVEMENT MISSED"
  - a cash counter that drains
  - hearts (MORALE)
  - GAME OVER
  - INSERT COIN with a countdown
  - CONTINUE
  - a FINAL SCORE that scores what matters
- **Bookends.** The opening image and line return at the end, changed (1994 stand → 2052 stand, "Kiddo… you already do").
- **Teasers stop before the turn.** Show the setup, the rise and one hint of the cost, never GAME OVER or the ending.

---

## 3. Game-text layer (the HUD)

Drawn on a 384×216 canvas with `template/font.js` (5×7 bitmap font, `drawText(ctx, s, x, y, colour, scale)`). It is scaled ×5 (1080p) or ×10 (4K) nearest-neighbour.

| Element | Spec |
|---|---|
| Top bar | 11 px black band at 50 %: `P1` + 5 hearts (left), cash or MOMENTS (centre), `YEAR ####` (right). Hidden on title, black cards and the end. |
| Dialogue box | 364×40 at (10,168), panel `rgba(8,8,16,.84)`, border `#e8e0d0`, name tag above it in the speaker's colour. Types at **20 characters per second**; leave at least 3 s on screen after the last character. |
| Stage card | Centred, gold border: `STAGE n` at scale 2, then `YEAR - TITLE`. 4 s. |
| Achievement | Slides in from the right, top-right, 4.6 s. Gold = unlocked, grey `#9a9a9a` = missed (with a falling triangle-wave jingle). |
| Captions and cards | Small panels with a pink border (`#ff9fd0`) for life events ("PLAYER 2 HAS JOINED"). |
| Ending text | High on screen (y 26–90), lines fading in about 2.8 s apart, the last word gold at scale 3. |

**Palette:**
- gold `#ffd23f`
- white `#fff8e8`
- red `#ff3b3b` / `#ff6b6b`
- green `#7ed957` / `#9be07a`
- pink `#ff9fd0`
- blue `#4fc3ff`
- panel `rgba(8,8,16,.84)`

**Speaker colours:**
- YOU `#4fc3ff`
- DAD `#9be07a`
- MAYA `#ff9fd0`
- JUNE `#ffd23f`

**Reading time.** Text that looked fine in the edit was too fast on first viewing. Rule of thumb: on-screen time ≥ 1.5 s + characters ÷ 12.

---

## 4. Sound

- **Real recorded effects only** for anything physical: coins, typing, phones, applause, rain. These are Epidemic Sound recordings fetched through Higgsfield into `audio/sfx/`. Synthesized "coded" effects were rejected.
- **Game sounds stay 8-bit.** Achievement jingles, stage chimes, the GAME OVER jingle, countdown ticks and the coin-in chord are oscillator tones (`tone()` in the template).
- **Effects sit inside the picture, not on top of it.** Everything except rain goes through the room bus (gain 0.38, low-pass 6.5 kHz, short reverb, wet 0.22). Rain plays dry.
- **Sync every effect to the frame where it happens.** Check frame grids and only make a sound while the action is on screen (typing only while the hands move).
- **Only make a sound when the screen shows its cause.** No ringing on a call already in progress, and no applause when nobody claps.

## 5. Music (the score carries a wordless film)

- **Model.** ElevenLabs Music v2.5 through Higgsfield, instrumental. Write **one cue per act**, with each cue's length matched to its section.
- **Approved sound world:** a mix of three styles, given a different style per era. The three cues come together in the finale.
  - 80s analog synth: childhood and ambition
  - pipe organ and ticking clock: collapse and time passing
  - post-rock guitars: rebuild and finale
- **Key plan.** Generated cues ignore the key you ask for. Measure each cue's key (librosa chroma) and pitch-shift with ffmpeg `rubberband` so every join is in a related key. Use the home key for happiness and its dominant (the V chord) for grief, so the turn resolves home.
- **Joins.** Place each incoming cue's first beat on the outgoing cue's beat grid. Use crossfades or dips, never hard stops, unless the picture cuts to black on purpose.
- **Loudness arc.** The film's climax must be its loudest moment and the voice its quietest bed. Check RMS in 0.5 s windows across every join and close any hole quieter than −45 dB unless it is intentional.
- **Under dialogue.** Duck the music, don't drop it: keep it 3–7 dB under the voice.
- **Tooling.** `tools/mkscore-v2.sh` is the reference cue-placement script, with a cue table plus dips.

## 6. Delivery

- 25 fps throughout. AI clips come out at 25 fps; 30 fps caused judder.
- **4K master.** Upscale every clip with Topaz at 2160p (`upscale_video`, provider topaz). Then encode H.264 High 5.1, CRF 13, preset medium, maxrate 80M, AAC 320k.
- **Repo preview.** 1080p, CRF 20, under 100 MB. Large files go in Git LFS.
- **A/B tests.** Use loudness-matched copies (identical integrated LUFS), one version per viewer.
- **Teasers.** 9:16 crops of the 4K clips, HUD redrawn at 216×384, about −14 LUFS.

## 7. QA checklist (every note we received)

- [ ] Continuity across cuts: objects that leave a shot don't reappear (the car), and nobody teleports (Dad's walk-up).
- [ ] Screens face the character, not the camera. If the audience needs to read a screen, use an over-the-shoulder insert.
- [ ] No stray props: floating phones, extra phones in crowds, extra fingers.
- [ ] Each shot reads as one continuous moment (the recital is one shot with the father and the girl together, not two shots).
- [ ] Emotion is restrained.
- [ ] Every line is readable at first viewing.
- [ ] Effects are quiet, synced and motivated by what's on screen.
- [ ] Music flows: no abrupt stops, joins on the beat and in related keys.
- [ ] Sharp at 4K: no re-pixelation, Topaz on every clip, checked on a close-up frame.
- [ ] Teaser doesn't spoil the turn.
