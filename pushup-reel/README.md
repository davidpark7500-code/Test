# Pushup Challenge Reel: production kit

The format is a talking-point stat funnel on screen while you do a max-effort set, with a comment-bait CTA at the end.
Source reference: the "where do you stand?" pushup reel (397K plays, 963 comments). The comment count is the point:
the CTA asks viewers to reply **with a video**, which drives engagement.

## What's here
| File | What it is |
|---|---|
| `reel.json` | All on-screen text, timings, rep counts, optional music. Edit this. |
| `build.py` | Turns your raw clip into a finished 1080x1920 reel with overlays. |
| `preview.mp4` | The layout on a blank background so you can see the timing before you film. |

## Filming checklist
- **Vertical (9:16), 1080p or 4K, 30 or 60fps.** Phone on the floor or a low stool, **side angle** at chest height, so chest-to-floor depth is visible. Viewers will call out half reps in the comments.
- Whole body in frame, head toward the **top third** (text sits there; the counter sits lower, around the floor line).
- Good light from the front/side, plain background.
- Start recording 2-3s before rep 1; that's where the hook text sits.
- Go to true failure. The struggle at the end is what people watch for.
- Total length target: **25-40s.** If your set is shorter than the stat cards (~20s), shorten or drop cards in `reel.json`.

## On-screen script (default in reel.json)
| Time | Text |
|---|---|
| 0-3s | CAN YOU DO **25 PUSHUPS?** |
| 3-6.5s | **130 MILLION** grown men in America |
| 6.5-10s | **~3 IN 4** are overweight or obese |
| 10-13.5s | **MOST** of them can't do 5 in a row |
| 13.5-17s | **MAYBE 32M** can knock out 10 |
| 17-20.5s | **HALF** of those can hit 25 |
| throughout | live rep counter |
| last 3.5s | **WHERE DO YOU STAND?** Drop a video of your max below |

## Caption (draft)
> Drop a VIDEO of your max pushup set in the comments.
>
> Roughly 130 million grown men in the US. About 3 in 4 are overweight or obese. My guess is most of them couldn't do 5 clean pushups in a row.
> That leaves maybe 32 million who could do 10. Half of those might hit 25.
>
> Any age. Full reps, chest to the floor.
>
> Where do you stand?
>
> #pushups #pushupchallenge #fitness #calisthenics #menshealth #fitover40 #homeworkout

## Building the final video
```bash
pip install pillow            # ffmpeg must also be installed
python3 build.py my_pushups.mp4 -o final.mp4
```
**Rep counter:** after you film, scrub through and note the second each rep finishes, then put them in `reel.json` → `reps.times`
(e.g. `[3.4, 4.2, 5.0, ...]`). That's accurate. Or skip it and set `total`, `first_rep_at`, `last_rep_at` for evenly spaced counts.
Evenly spaced will drift because your last reps are slower, so use real times if you care about it looking right.

**Music:** put a file path in `music.file`. Use a track from Instagram's library instead if you want it to count as "trending audio"; add that in the app, not here.

**Edit in CapCut instead?** Use `preview.mp4` as your timing reference and copy the text from the table above.
