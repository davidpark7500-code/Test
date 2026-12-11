# [Business Name]: Brand Rules

> AI-readable brand rules. Every design for this business must follow this file.
> When a rule is missing and something comes out wrong, add the rule here.

## Essence
- What we are: [one line]
- Who it's for: [one line]
- Personality: [trait], not [overdone version]; [trait], not [...]; [trait], not [...]
- Style: [primary style from design-styles.md] (+ accent: [style], used only for [layer]). For this brand it means: [2–3 concrete principles]
- Visual thesis: [2–3 sentences from the mood-board read, e.g. "Moody, like a flower shop lit up at night. Wild, imperfect stems. One bright pink against deep berry."]

## Colour
| Role | Name | Hex | Use |
|---|---|---|---|
| Dominant | | # | ~60%: backgrounds, large fields |
| Supporting | | # | ~30% |
| Accent | | # | ≤10%: CTAs, highlights only |
| Neutral dark | | # | body text |
| Neutral light | | # | surfaces |

Approved text pairings (WCAG AA ≥4.5:1): [list]
Never: [e.g. accent as a background, accent on supporting]

## Type
- Display: [Font], weights [x], headings only, ≥24px, [case/tracking rule]
- Body: [Font], weights [x], ≥16px, line-height 1.5
- Scale: H1 [ ] / H2 [ ] / H3 [ ] / Body [ ] / Small [ ]
- Licence: [source + licence]

## Logo
- Type: [pictorial / lettermark / wordmark / combination / emblem / abstract / mascot]. Why: [one line]
- Responsive set: full lockup [path] → compact [path] → mark-only [path] → app icon/favicon [path]
- Architecture: [branded house / sub-brands / endorsed / house of brands]. Shared: [type, grid, voice]. Varies per product: [accent colour, icon]. Naming pattern: [e.g. "[Master] [Product]"]
- Files: [paths]
- Clear space: [n × element]; minimum size: [px]
- Use mono or reversed on photos; never on busy areas
- Never stretch, recolour outside the palette, add shadows or rotate

## Imagery
- Subjects: [real product/place/people]
- Light: [ ]; Grade: [ ]; Composition: [ ]
- Which photos to use: [folder path or rule]. Never leave empty image boxes.
- No text baked into images

## Layout & shape
- Grid: [ ]; alignment: [left-aligned / asymmetric], not everything centred
- Radius: [0 / 2px / fully round] (pick one philosophy)
- Borders/shadows: [rule]
- Density: [airy / dense]

## Voice
- Sounds like: [ ]
- Do: [example line]
- Don't: [example line]
- Words we use: [ ]; words we never use: unlock, elevate, seamless, empower, [ ]

## Bans
Everything in the ban list, plus: [business-specific bans]

## App UI (if applicable)
Map the brand to tokens; keep this block in sync with the tokens file.
Follow `references/ui-fundamentals.md`; this block records the brand-specific values.
```css
:root {
  /* Primary ramp (lighten for tinted backgrounds, darken for text) */
  --primary-50: #; --primary-100: #; --primary-500: #; --primary-700: #; --primary-900: #;
  --color-bg: #;
  --color-surface: #;          /* dark mode: lighter than bg */
  --color-surface-raised: #;   /* dark mode: lighter again (popovers) */
  --color-text: #;
  --color-muted: #;
  --color-border: #;           /* dark mode: low contrast */
  --color-accent: #;
  /* Semantic */
  --color-info: #; --color-success: #; --color-warning: #; --color-danger: #;
  --font-display: "", serif;   /* marketing moments only */
  --font-body: "", sans-serif; /* all product UI */
  --text-sizes: 12 14 16 20 24 /* dashboards ≤24; marketing ≤6 sizes */;
  --tracking-display: -0.025em; --leading-display: 1.15;
  --space: 4px;                /* 4, 8, 12, 16, 24, 32, 48, 64, 96 */
  --radius: ;
  --shadow-card: 0 1px 3px rgb(0 0 0 / .06);   /* subtle */
  --shadow-popover: 0 8px 24px rgb(0 0 0 / .12); /* stronger for higher elevation */
}
```
- Buttons: [style]; padding ≈ 2:1 horizontal:vertical; states: default, hover, pressed, disabled, loading
- Inputs: [style]; focus ring [colour]; error = red border + a message that says how to fix it; warning state
- Cards: only where the content is a card; hierarchy order [image → title → key value → meta]
- Icons: [set + stroke weight], size = the adjacent line-height, never emoji
- Motion and micro-interactions: [restrained or playful]; key confirmations: [copy, save, send…]; respects reduced motion
- Overlays: text on images uses a gradient [± progressive blur], never a flat dark layer
- Empty states and loading: [on-brand treatment; skeletons or spinners]
