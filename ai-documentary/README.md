# The Year It Acted
An 11-minute documentary on AI in 2026 and what people expect for 2027. It follows one mystery, what an escaped AI was looking for, through five "locks" that gave way. It is made in a paper-collage explainer style inspired by Vox. It is not made by or connected to Vox.

- `the-year-it-acted.mp4`: the film (720p, captions embedded; GitHub limits files to 100 MB, so the 1080p version is separate); `.srt` is the same captions as a file
- `SOURCES.md`: every source, and how each was checked
- `script.py`: narration and shots; `build.py` makes the timeline, `render.js` and `render.html` draw it, `mix.py` mixes the sound; `words.json` holds the narration's word timings
- `collage_assets.py`: turns the stills into halftone prints and paper cutouts
- `FOOTAGE.md`: every news clip used, with network, date and recording
- `footage.py`: network, date and crop for each clip; `clips.py` cuts them into frames
- `DISTRIBUTION.md`: release plan
- `assets/`: narration, music, fonts, and the AI-generated stills, prints and cutouts
- `shorts/`: five vertical shorts, and the code that makes them (`shorts.py` for timing, captions and sound, `vertical.js` for the layout, `shorts.js` to render)
- `thumbnail-a.jpg`, `thumbnail-b.jpg`: YouTube thumbnails, drawn by `shorts/thumb.js`
