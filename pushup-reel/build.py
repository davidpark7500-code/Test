#!/usr/bin/env python3
"""Turn a raw pushup clip into a 1080x1920 reel with hook, stat cards,
rep counter and call-to-action, driven by reel.json.

Usage:
  python3 build.py my_pushups.mp4 -o reel.mp4 [-c reel.json]
  python3 build.py --placeholder -o preview.mp4   # preview with no footage

Requires: ffmpeg/ffprobe on PATH, Pillow (pip install pillow).
"""
import argparse, json, os, subprocess, sys, tempfile
from PIL import Image, ImageDraw, ImageFont

W, H = 1080, 1920
HERE = os.path.dirname(os.path.abspath(__file__))

FONT_CANDIDATES = [
    "/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf",
    "/Library/Fonts/Arial Black.ttf",
    "/System/Library/Fonts/Supplemental/Arial Black.ttf",
    "C:/Windows/Fonts/ariblk.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]


def font(size):
    for p in FONT_CANDIDATES:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default(size)


def canvas():
    return Image.new("RGBA", (W, H), (0, 0, 0, 0))


def text_centered(d, y, s, size, fill=(255, 255, 255, 255), stroke=8):
    f = font(size)
    w = d.textlength(s, font=f)
    while w > W - 120 and size > 30:  # shrink to fit
        size -= 4
        f = font(size)
        w = d.textlength(s, font=f)
    d.text(((W - w) / 2, y), s, font=f, fill=fill,
           stroke_width=stroke, stroke_fill=(0, 0, 0, 255))
    return y + size * 1.1


def box(d, y0, y1, alpha=150):
    d.rounded_rectangle([60, y0, W - 60, y1], radius=36, fill=(0, 0, 0, alpha))


# Instagram covers roughly the top 220px and bottom 420px with UI.
# All text below stays inside y = 260 .. 1480.

def render_hook(lines):
    im = canvas(); d = ImageDraw.Draw(im)
    y = 300
    for i, ln in enumerate(lines):
        col = (255, 214, 0, 255) if i == len(lines) - 1 else (255, 255, 255, 255)
        y = text_centered(d, y, ln, 130, col, 10)
    return im


def render_stat(big, small, disclaimer=None):
    im = canvas(); d = ImageDraw.Draw(im)
    box(d, 270, 590)
    text_centered(d, 300, big, 140, (255, 214, 0, 255), 6)
    text_centered(d, 470, small, 58, stroke=4)
    if disclaimer:
        text_centered(d, 600, disclaimer, 34, (220, 220, 220, 255), 3)
    return im


def render_counter(n, label):
    im = canvas(); d = ImageDraw.Draw(im)
    f = font(210); s = str(n)
    w = d.textlength(s, font=f)
    d.text(((W - w) / 2, 1180), s, font=f, fill=(255, 255, 255, 255),
           stroke_width=12, stroke_fill=(0, 0, 0, 255))
    text_centered(d, 1410, label, 50, (255, 214, 0, 255), 5)
    return im


def render_cta(lines, sub):
    im = canvas(); d = ImageDraw.Draw(im)
    box(d, 560, 1060, 170)
    y = 600
    for i, ln in enumerate(lines):
        col = (255, 214, 0, 255) if i == len(lines) - 1 else (255, 255, 255, 255)
        y = text_centered(d, y, ln, 130, col, 8)
    text_centered(d, y + 30, sub, 52, stroke=4)
    return im


def duration(path):
    out = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries",
                                   "format=duration", "-of", "csv=p=0", path])
    return float(out.strip())


def has_audio(path):
    out = subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "a",
                                   "-show_entries", "stream=index", "-of", "csv=p=0", path])
    return bool(out.strip())


def make_placeholder(path, seconds=30):
    vf = ("drawbox=x=0:y=0:w=iw:h=ih:color=0x1c2430@1:t=fill,"
          "drawtext=text='YOUR PUSHUP FOOTAGE':fontcolor=0x5a6a80:fontsize=70:"
          "x=(w-tw)/2:y=(h-th)/2+100")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i",
                    f"color=c=black:s={W}x{H}:r=30:d={seconds}",
                    "-f", "lavfi", "-i", f"anullsrc=r=44100:cl=stereo",
                    "-vf", vf, "-t", str(seconds), "-c:v", "libx264", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-shortest", path], check=True)


def rep_times(cfg):
    r = cfg["reps"]
    if r.get("times"):
        return sorted(float(t) for t in r["times"])
    n = int(r.get("total", 0))
    if n <= 0:
        return []
    a, b = float(r["first_rep_at"]), float(r["last_rep_at"])
    if n == 1:
        return [a]
    return [a + i * (b - a) / (n - 1) for i in range(n)]


def build(src, out, cfg):
    dur = duration(src)
    tmp = tempfile.mkdtemp(prefix="reel-")
    events = []  # (png, start, end)

    def add(im, name, a, b):
        a, b = max(0.0, a), min(dur, b)
        if b <= a:
            return
        bbox = im.getbbox() or (0, 0, 2, 2)
        x, y = bbox[0] - bbox[0] % 2, bbox[1] - bbox[1] % 2
        p = os.path.join(tmp, name + ".png")
        im.crop((x, y, bbox[2], bbox[3])).save(p)
        events.append((p, a, b, x, y))

    h = cfg.get("hook")
    if h:
        add(render_hook(h["lines"]), "hook", h["start"], h["end"])

    disc = cfg.get("disclaimer") or {}
    for i, s in enumerate(cfg.get("stats", [])):
        show_disc = disc and disc["start"] <= s["start"] < disc["end"]
        add(render_stat(s["big"], s["small"], disc.get("text") if show_disc else None),
            f"stat{i}", s["start"], s["end"])

    c = cfg.get("cta")
    cta_start = dur - float(c["seconds_from_end"]) if c else dur

    times = rep_times(cfg)
    label = cfg["reps"].get("label", "REPS")
    for i, t in enumerate(times):
        end = times[i + 1] if i + 1 < len(times) else cta_start
        add(render_counter(i + 1, label), f"rep{i+1}", t, end)

    if c:
        add(render_cta(c["lines"], c["sub"]), "cta", cta_start, dur)

    # ffmpeg graph: scale/crop source to 9:16, then stack overlays
    inputs = ["-i", src]
    for p, a, b, _, _ in events:
        inputs += ["-loop", "1", "-framerate", "30", "-t", f"{b - a:.3f}", "-i", p]
    music = cfg.get("music", {}).get("file")
    if music:
        music = music if os.path.isabs(music) else os.path.join(HERE, music)
        inputs += ["-i", music]

    fg = [f"[0:v]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1,fps=30[v0]"]
    last = "v0"
    for i, (_, a, b, x, y) in enumerate(events, start=1):
        fg.append(f"[{i}:v]format=rgba,setpts=PTS+{a:.3f}/TB[o{i}]")
        fg.append(f"[{last}][o{i}]overlay={x}:{y}:eof_action=pass[v{i}]")
        last = f"v{i}"

    amap = []
    src_audio = has_audio(src)
    if music:
        mi = len(events) + 1
        vol = cfg["music"].get("volume", 0.25)
        if src_audio:
            fg.append(f"[{mi}:a]volume={vol}[m];[0:a][m]amix=inputs=2:duration=first:normalize=0[a]")
        else:
            fg.append(f"[{mi}:a]volume={vol},atrim=0:{dur:.3f}[a]")
        amap = ["-map", "[a]"]
    elif src_audio:
        amap = ["-map", "0:a"]

    script = os.path.join(tmp, "graph.txt")
    with open(script, "w") as fh:
        fh.write(";\n".join(fg))
    cmd = ["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex_script", script,
           "-map", f"[{last}]", *amap, "-t", f"{dur:.3f}",
           "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p",
           "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out]
    subprocess.run(cmd, check=True)
    print(f"wrote {out}  ({dur:.1f}s, {len(times)} reps, {len(events)} overlays)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("clip", nargs="?")
    ap.add_argument("-o", "--out", default="reel.mp4")
    ap.add_argument("-c", "--config", default=os.path.join(HERE, "reel.json"))
    ap.add_argument("--placeholder", action="store_true", help="build a preview without footage")
    a = ap.parse_args()
    cfg = json.load(open(a.config))
    src = a.clip
    if a.placeholder:
        src = os.path.join(tempfile.mkdtemp(), "placeholder.mp4"); make_placeholder(src)
    if not src:
        ap.error("give a clip path or --placeholder")
    build(src, a.out, cfg)


if __name__ == "__main__":
    sys.exit(main())
