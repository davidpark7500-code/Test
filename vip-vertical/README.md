# Longevity VIP · 60-second vertical video

1080×1920, 30 fps, ~62 s, ElevenLabs narration + soft music bed, -14 LUFS.

- `src/content.js` — every on-screen word, number, and the narration text per scene.
- `assets/vo/vo1–6.mp3` — the ElevenLabs narration clips (one per scene).
- `node build.mjs && node render.mjs` — rebuild and render to `build/vip-vertical.mp4`.
- `build/vip-vertical.html` — preview player (open in a browser, press Space).

Changing a scene's narration text means generating a new clip for it; on-screen
elements are timed to the words listed as `cue` in content.js.
