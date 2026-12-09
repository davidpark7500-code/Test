# Image brief template

Fill this from `brand.md` and the mood-board read, then send it to Nano Banana 3 on Higgsfield (default) or Codex (see SKILL.md Stage 5 for when to use which). Generate 3–4 variations per shot. Download results right away; some services don't keep files.

```
SUBJECT: [what's in frame: real product, place or people for this business]
BRAND MOOD: [2–3 sentences from the mood-board direction]
PALETTE: dominant #____, supporting #____, accent #____ (accent ≤10% of frame)
LIGHTING: [e.g. low warm tungsten at night / flat overcast daylight / hard noon sun]
COMPOSITION: [off-centre subject, negative space on the left for headline, crop tight, etc.]
TEXTURE / FINISH: [film grain, matte, slightly imperfect, natural mess left in]
CAMERA: [35mm documentary / overhead flat-lay / 85mm shallow depth]
ASPECT: [4:5 social / 16:9 hero / 1:1]
AVOID: text, letters, logos, watermarks; smiling stock people at laptops; plastic CGI sheen;
       perfectly symmetrical arrangements; [any ban-list items relevant to imagery]
```

Tool settings:
- **Nano Banana 3**: model `nano_banana_3`; attach mood-board images as `image_references`; `resolution` 2k for drafts and 4k for finals; `batch_size` 3–4; `background: transparent` + PNG for product cut-outs; `output_format: svg` for logo concept drafts only. Estimate the cost first.
- **Codex**: paste the brief as-is and ask it to save the outputs to `design/images/` with descriptive filenames.

Rules:
- **No words in images.** Add type afterwards in the real brand font.
- Use the user's real photos whenever they have them. Generated images fill gaps; they don't replace the real business.
- API keys go in a local `.env` the user edits themselves, never in chat.
