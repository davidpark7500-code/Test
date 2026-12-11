# Design loop (builder + critic)

Source: the video credits this technique to Jack Roberts. The builder doesn't grade its own work. A separate critic agent compares the output against a gold-standard reference and the brand rules, and the builder iterates until the critic passes it.

## Steps

1. **Gold standard**: get one reference the user loves for this asset type (image file or URL). Save it as `design/reference.<ext>`.
2. **Build**: create the asset following `brand.md` and the ban list.
3. **Render**: screenshot with Playwright at the target size (deviceScaleFactor 1 for critique). Save as `design/round-N.png`.
4. **Critique**: spawn a subagent (Agent tool) with the prompt below, passing the reference path, the screenshot path, `brand.md`, and `references/ban-list.md`.
5. **Fix** every item the critic lists. Re-render. Re-critique.
6. **Stop** when the critic returns PASS or after 5 rounds. Show the user the final version, the critic's last report, and (if any) the round the critic judged most human.

## Critic prompt

```
You are a senior brand designer acting as a critic. You do not build anything.

Inputs:
- Gold-standard reference: {reference_path}
- Candidate: {screenshot_path}
- Brand rules: {brand_md_path}
- Ban list: {ban_list_path}

Open both images and compare them side by side. Report:

1. MISMATCHES vs the reference's level of craft: spacing, hierarchy, scale contrast,
   density of text, colour intensity, image quality, alignment, rhythm. Be specific
   ("headline is 20% too small relative to the image", not "improve hierarchy").
2. BRAND VIOLATIONS: any departure from brand.md (wrong hex, wrong font, wrong voice,
   logo misuse, photo style).
3. BAN LIST HITS: any item from the ban list, named.
3b. UI CHECK (app screens only): run the 12-point checklist at the end of
   references/ui-fundamentals.md and list every failure.
4. AI TELL CHECK: "Does this look like Claude/an AI made it?" Answer YES or NO
   and list each tell.
5. VERDICT: PASS only if there are no brand violations and no ban list hits, AI tell is
   NO, and mismatches are minor. Otherwise FAIL.
6. If this is round 2 or later and an earlier round looked more human, say which and why.

Return a numbered fix list ordered by visual impact. Max 10 items.
```

## Notes
- Over-polishing makes things look *more* AI-made. If the critic prefers a rougher round, keep its imperfections deliberately and fix only the real errors.
- If the same issue fails twice, the cause is usually a missing rule. Add it to `brand.md`.
