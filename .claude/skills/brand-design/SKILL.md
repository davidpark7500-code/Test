---
name: brand-design
description: Build a distinctive brand identity or app UI that does not look AI-generated. Runs a 7-stage process (ban list, borrowed brand-book structure, mood board read, two-font pairing, logo and image briefs, brand motion video, brand book plus brand.md design system, critic design loop). Use whenever the user asks for branding, a brand book or brand guidelines, a logo direction, a visual identity, logo types (wordmark, lettermark, emblem, mascot and others), brand architecture for multiple products or sub-brands, a named design style (Art Deco, Japandi, Y2K, neo-brutalism and others), a design system, a landing page, an app UI or screen design, UI/UX fundamentals (hierarchy, spacing, component states, dark mode, micro-interactions), social graphics, a brand video, reel or animated social post, or says something "looks like AI made it", "looks generic" or "looks like every other app". Also use before designing any new app screen or marketing asset when a brand.md exists in the project, so the asset follows it.
---

# Brand & App Design

Why this exists: with no references, a model produces the statistical average of every site it has seen. Cream background, terracotta or purple accent, Inter, rounded cards, emoji icons. Every stage below adds one more concrete reference so the output can't fall back on that average.

**Core rule: show, don't describe.** "Clean but warm" means nothing. Images, named fonts, hex codes and a gold-standard reference mean something. Ask the user for references before you design anything.

## Stage 0: Check for an existing brand

1. Look for `brand.md` (project root, `design/`, or `.claude/`). If it exists, read it and **skip to Stage 7** for any new asset. Follow it over your own taste.
2. If not, run Stages 1–6. Interview the user one stage at a time; don't dump every question at once.

## Stage 1: Load the ban list

Read `references/ban-list.md` before producing any visual. Treat it as hard constraints. When you would have reached for a banned item, pick an alternative that suits *this* business and say what you picked and why.

## Stage 2: Borrow a structure, not a look

Ask which published brand guidelines the user likes the layout of (examples in `references/brand-book-structure.md`). Use that **section structure** for the brand book. Never copy their logo, fonts, colours or wording. If the user has no preference, use the default structure in that file.

## Stage 3: Read the mood board

Ask for 6–10 images (Pinterest, Savee, Visual Journal, Rebrand Gallery, photos of real places). Search terms for them: `<business type> branding`, `<business type> packaging`, `<mood> <business type> interior`.

When you get the images, don't just extract colours. Report:
- **Patterns**: what repeats across the images (palette family, contrast, texture, composition, imperfection vs polish).
- **Why they likely like it**: the feeling in plain words ("moody, like a shop lit up at night"; "a bit wild, not perfect").
- **Brand direction**: 2–3 sentences that become the brand's visual thesis.
- **Draft palette**: 1 dominant, 1–2 supporting, 1 accent, 2 neutrals, as hex codes sampled from the images and adjusted for contrast.

**Pick a named style.** Match the mood-board findings against `references/design-styles.md` (50 named styles, from Art Deco to neo-brutalism). Suggest 2–3 that fit, with one line each on why. The user picks one primary style and, at most, one accent style. Translate the style's principles to this business; don't make a period costume. Record the choice in `brand.md`.

If the user can't supply images, offer three contrasting styles from `references/design-styles.md` and let them pick. Don't invent one silently.

## Stage 4: Two fonts

Exactly two families: a **display font with personality** for headings (the brand's voice) and a **plain, very readable body font**. Optional third: a mono for data-heavy apps only.

- Use `references/font-pairings.md` for vetted pairings sorted by vibe. Offer 3 pairings that suit the mood board, with one line each on why.
- If the user shows a font they saw in the wild, identify it (or send them to WhatTheFont) and propose the closest free option.
- **Check the licence.** Prefer Google Fonts (OFL) and Fontshare (free for commercial use). Flag if a font can't be redistributed to a client.

## Stage 5: Logo and imagery

**Brand architecture first:** if the user has, or plans, more than one product, app or service, decide the architecture before designing any logo (branded house, sub-brands, endorsed, or house of brands; see `references/logo-types.md`). This decides whether you're designing one logo or a system.

**Logo:** ask for 3–5 logos they like the *style* of (Logo System, logosystem.co, sorts by style). Use `references/logo-types.md` to recommend which of the 7 types fit the name and the job, with reasons. Produce **9 concepts** across **at least 4 of the 7 types** (pictorial, lettermark, wordmark, combination, emblem, abstract, mascot). Don't default to a combination mark. Build them as clean SVG using the brand fonts and palette. Test each at 16px, 32px and 512px, in one colour, and reversed. Deliver a responsive set for the winner: full lockup, compact lockup, mark-only, and favicon/app icon. If a `logo-design` skill is available, use it for construction and the file set.

**Photos and illustrations:** Claude doesn't make raster images itself. Use one of these two tools, in this order:

1. **Nano Banana 3 via Higgsfield** (default): `generate_image` with model `nano_banana_3`. Pass the mood-board images as `image_references` (max 14). Use `resolution` 2k for drafts and 4k for finals, `batch_size` 3–4 for variations, and `background: transparent` with PNG for cut-outs. For logo *concepts*, `output_format: svg` gives vector drafts; rebuild the chosen one by hand as clean SVG before delivery. It uses Higgsfield credits, so run `estimate_image_cost` and tell the user the cost before a batch.
2. **Codex** (alternative): use it when the user asks for Codex, wants images billed to their ChatGPT subscription instead of credits, or Higgsfield isn't connected. It needs the Codex desktop app or CLI on the user's machine, signed in with ChatGPT. Hand it the same brief and have it save images into the project folder. If Codex isn't installed in the current environment, say so and fall back to Nano Banana 3, or ask the user to run it locally.

Write the brief from `references/image-brief.md`: exact hex codes, the mood-board findings, lighting, composition, and **no text in images**. Add text afterwards in the real brand font. Never paste API keys into chat. Have the user paste them into a local env file you open for them.

## Stage 5b: Brand motion (optional, when video is in scope)

Use **Happy Wan via Higgsfield** (`generate_video`, model `happy_wan`) for short brand clips: social Reels and TikToks, website hero loops, animated product shots, and re-edits of existing videos to match the brand. Run it only after the palette, fonts and imagery are approved; motion amplifies whatever is off.

- **Standard or Prime:** start with `happy_wan` for drafts. Offer `happy_wan_prime` for finals only after comparing both prices with `estimate_video_cost`. Higgsfield doesn't document how Prime differs, so don't promise a quality gain.
- **Cost:** video costs far more than images. Always estimate first and tell the user the price. Draft at 480p or 720p with 5-second clips. Make finals at 1080p only once a draft is approved.
- **Modes:** `generate` for new clips, `video_edit` to restyle one existing video (exactly one `video_references`), and `video_extend` to continue a clip.
- **On-brand inputs:** pass approved brand stills and the logo as `image_references` (max 50). To animate one approved still, use `start_image` instead, because it can't be combined with reference media.
- **No text in the generated video.** Add titles, captions and the logo afterwards in the real brand font (HTML/canvas + ffmpeg, as in this repo's promo tooling). Generated lettering drifts off-brand.
- **Audio:** `generate_audio` is on by default. Turn it off when the user will add licensed music or a voiceover.

Write the brief from `references/video-brief.md`. Run each final clip through the Stage 7 loop: the critic reviews 3 frames (start, middle, end) as stills, plus the motion notes.

## Stage 6: Put it in place

Produce two files:

1. **Brand book** (`brand-book.html`, standalone, opens in a browser): logo and misuse rules, colours with hex/RGB and usage ratios, font pairing with a type scale, photo style with examples, voice and tone, dos and don'ts. Offer to export it to PDF. This is the client-facing deliverable.
2. **`brand.md`**: the same rules as short plain text for AI tools, from `templates/brand.md`. This is the file that does the work. Save it at the project root. If the user has Claude Design, tell them to run `/design` and say "save this as a design system for my business using my brand.md".

For **app UI** work, follow `references/ui-fundamentals.md` (signifiers, hierarchy, a 4-point spacing system, type sizing, semantic colour, dark mode, shadows, component states, micro-interactions, overlays). Also emit design tokens (CSS custom properties or a Tailwind theme) generated from `brand.md`, so code and brand can't drift. See the App UI section of `templates/brand.md`. In product UI, use one font family (the body font) at several weights; save the display font for marketing moments.

**Consistency test:** produce three assets from the same brand: an Instagram post (1080×1350), a presentation slide (1920×1080), and a website hero (or the app's main screen). They should look like one business made them. If one looks off, a rule is missing. **Add the rule to `brand.md`, not just to the chat**, then regenerate.

## Stage 7: The design loop (every significant asset)

Don't hand the user a first draft. Run `references/design-loop.md`:

1. Get one **gold-standard reference** the user loves (a poster, a landing page, an app screen).
2. Build your version, following `brand.md`.
3. Render it to a screenshot (Playwright is available) and spawn a **critic subagent** that compares it side by side with the reference, `brand.md`, and the ban list, and also answers: "Does this look like Claude made it?"
4. Fix what the critic lists. Repeat until the critic passes it, up to 5 rounds. Then show the user, along with the critic's last verdict.

Watch for this failure: **more polish can read as more AI.** If the critic says an earlier, rougher round looked more human, keep the rough quality on purpose (asymmetry, uneven rhythm, real photography, one unexpected choice) and don't sand it off.

## Outputs checklist

- [ ] `brand.md` (AI-readable rules), saved in the project
- [ ] `brand-book.html` (human/client-facing)
- [ ] Logo SVGs (full lockup, compact, mark-only, app icon, mono, reversed) when a logo was in scope
- [ ] Brand architecture recorded in brand.md, when there are multiple products
- [ ] Brand clips (Happy Wan) with type added in the brand font, when video was in scope
- [ ] Design tokens file (for app work)
- [ ] Three-asset consistency test, passed
- [ ] Design-loop verdict for each delivered asset

## Selling it

This process works as a service for small businesses whose "brand" is a Canva logo: brand book plus `brand.md` in an afternoon, then a website that follows it. When doing client work, confirm font licences allow handover and that the client owns the generated imagery under the image tool's terms.
