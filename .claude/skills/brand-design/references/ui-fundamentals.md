# UI fundamentals

Source: Kole Jain, "Every UI/UX Concept Explained in Under 10 Minutes". The numbers and rules come from the video unless marked *(skill addition)*. Where the video conflicts with this skill's brand rules, the resolution is stated.

Use this for every app screen, dashboard and landing page. The brand (`brand.md`) decides how it *looks*; this file decides whether it *works*.

## 1. Affordances & signifiers
The UI should explain itself without instructions.
- A **container** groups related items. Anything outside it reads as unrelated.
- A **filled or highlighted** item reads as selected; the rest read as switchable.
- **Greyed-out** reads as inactive.
- Every interactive element needs signifiers: a pressed state, a highlighted active nav item, a hover state, and a tooltip where the action isn't obvious.

## 2. Visual hierarchy
Hierarchy comes from **contrast**: big vs small, colourful vs plain, top vs bottom.
- Most important information: **top, large, bold**. Secondary details (date, time, metadata): smaller and below.
- Something that needs to stand out (like a price) gets a *different* treatment: position (top right), colour (the accent), weight.
- **Use images wherever possible.** They add colour and make scanning fast.
- Replace labels with structure: for "from → to", use icons and alignment instead of writing "From:" and "To:".
- It's not an exact science. Several layouts can be right if they follow these principles.
- A card that reads like a spreadsheet row has no hierarchy. Fix it before styling anything else.

## 3. Grids, layout & spacing
- Grids are guidelines, not law. Custom landing pages often break the column grid; use grids for **repeating, structured content** (galleries, blogs, feeds).
- Responsive columns: **12 desktop / 8 tablet / 4 mobile**.
- **White space matters more than grids.** Let things breathe.
- Default to **32px between section items**. Pull related items closer together (announcement bar + headline; headline + subtext). Grouping is hierarchy too.
- **4-point system:** every spacing and size value is a multiple of 4. Not because 4 looks better, but because values always halve cleanly, which keeps things consistent. Token scale: 4, 8, 12, 16, 24, 32, 48, 64, 96.

## 4. Typography
- **Large text (≥32px):** letter-spacing **−2% to −3%**, line-height **110–120%**. The video calls this close to a hack: it makes big text look professional instantly.
- **Marketing sites and landing pages:** at most **6 font sizes**, with a wide range.
- **Dashboards and dense apps:** a narrow range; **rarely larger than 24px**, because information density is higher.
- Body text: line-height 140–160%, at least 16px on web *(skill addition)*.
- Text hierarchy comes from size + weight + colour (full vs muted text). Don't use size alone.

**Conflict resolved: one font vs two.** The video says one sans-serif is enough for any design. Stage 4 of this skill says two. Resolution:
- **Product UI (app screens, dashboards, settings):** use **one family**, the brand's body font, at several weights. The display font only appears in large marketing moments (onboarding hero, empty-state headlines, the landing page).
- **Brand and marketing surfaces:** two fonts, per Stage 4.
- The ban list still applies. The "nice sans-serifs" the video recommends include the overused defaults (Inter and similar). Pick the body font from `font-pairings.md`.

## 5. Colour
- **Start with one primary** (the brand colour). Lighten it for tinted backgrounds; darken it for text. That's already half a **colour ramp**.
- Build a full ramp per hue (50–950, about 10 steps) for chips, states and charts *(the ramp format is a skill addition; the video only describes the idea)*.
- **Semantic colours** carry meaning: blue = trust/info, red = danger/urgency, yellow = warning, green = success. Use them for signifiers (focus rings, "New" chips, alerts).
- **Use colour for purpose, not decoration.** "Let the colour find you": add colour where something needs attention or carries meaning.

## 6. Dark mode
- Borders: **lower the contrast**. A light border on dark is too harsh.
- **No shadows for depth.** Instead make raised surfaces **lighter** than the background (bg < card < popover).
- Chips and badges: **lower saturation and brightness**; flip to a tinted background + brighter text for hierarchy.
- The dark base doesn't have to be navy or grey. Deep purple, red or green works if it fits the brand.
- Re-check contrast (WCAG AA) in both modes *(skill addition)*.

## 7. Shadows (light mode)
- Most shadows are too strong: **lower the opacity, increase the blur**.
- Strength depends on elevation: **cards get subtle shadows; popovers, menus and modals get stronger ones**.
- Inner + outer shadows can make raised, tactile buttons.
- **If the shadow is the first thing you notice, it's wrong.**
- This fits the ban list: the ban is on *every section in a rounded card with a soft shadow*. Shadows belong on elevated elements, not on everything.

## 8. Icons & buttons
- **Icon size = the line-height of the text next to it** (e.g. 24px), then tighten the gap. Most icons are too big.
- **Ghost buttons:** no background until hover (sidebar links are ghost buttons). Use them for secondary CTAs beside a primary.
- **Button padding:** horizontal padding ≈ **2×** vertical padding.
- Buttons work with or without icons; keep icon + label spacing consistent.

## 9. Feedback & states
**Every user action needs a response.**
- Buttons need **at least 4 states**: default, hover, active/pressed, disabled. Add **loading** (spinner) for async actions.
- Inputs need **focus** (ring in the primary or info colour), **error** (red border + message saying what's wrong and how to fix it), and sometimes **warning**.
- System feedback: spinners or skeletons while fetching, success messages on completion, empty states that tell you what to do next *(empty states are a skill addition)*.

## 10. Micro-interactions
Feedback taken one step further: it **confirms** the action happened.
- Example: a copy button has hover and press states, but only a small "Copied" chip sliding up confirms the copy.
- Range: practical (confirmation, progress) to playful (delight). Match the brand's personality: a finance app stays restrained; a game app can play.
- Respect `prefers-reduced-motion` *(skill addition)*.

## 11. Overlays (text on images)
- Don't leave text over a raw image, and avoid a flat full-screen dark overlay, which kills the image.
- Use a **linear gradient** from transparent (image visible) to a text-readable colour where the text sits.
- For a premium feel, add a **progressive blur** on top of the gradient.

## Inspiration
Look at real products before designing a section: **Mobbin** (mobbin.com; a paid library of real mobile and web app screens and flows, and the video's sponsor). Search for the specific pattern (onboarding, paywall, settings, checkout) and use it as the Stage 7 gold-standard reference. Free alternatives *(skill addition)*: Page Flows, Land-book, and real apps on your phone.

## UI critique checklist (give this to the Stage 7 critic for app screens)
1. Can you tell what's clickable, selected and disabled without labels?
2. Is the most important thing on each card or screen the biggest, highest and most contrasted?
3. Are all spacing values multiples of 4? Are related items grouped closer than unrelated ones?
4. Do large headings have tightened tracking and 110–120% line-height?
5. Do sizes stay within 6 (marketing) or ≤24px max (dashboard)?
6. Does every use of colour carry meaning? Are the semantic colours used correctly?
7. Dark mode: lighter raised surfaces, soft borders, desaturated chips?
8. Are shadows invisible-until-noticed, and stronger only on higher elevations?
9. Are icons the same size as the line-height? Is button padding about 2:1?
10. Does every interactive element have all its states (including loading, error, empty)?
11. Does each key action have a confirming micro-interaction?
12. Is text on images readable through a gradient (± blur), not a flat overlay?
