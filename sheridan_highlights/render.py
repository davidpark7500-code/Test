import json, sys, wave, subprocess, math, re
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, FPS = 1080, 1920, 30
INTRO = 1.3          # seconds of title animation before audio starts
TAIL = 0.8
AMBER = (245, 165, 36)
WHITE = (255, 255, 255)
FONTDIR = "/usr/share/fonts/opentype/inter/"
F_CAP = ImageFont.truetype(FONTDIR + "InterDisplay-Black.otf", 96)
F_TITLE = ImageFont.truetype(FONTDIR + "InterDisplay-Black.otf", 110)
F_SMALL = ImageFont.truetype(FONTDIR + "Inter-Bold.otf", 30)
F_NAME = ImageFont.truetype(FONTDIR + "InterDisplay-SemiBold.otf", 40)

FIXES = {
    "01_collected": {3: "saw", 4: "it", 5: "as", 6: "already", 7: "happened."},
    "02_giraffe": {31: "kick it.", 32: "Kicked it", 44: "kick it"},
    "03_spartan": {36: "thigh", 47: "", 48: "", 60: "I'd", 61: "", 62: "", 63: "die"},
}
SPEAKER = {"01_collected": "Amanda Sheridan"}

def ease(t):  # easeOutCubic
    t = min(max(t, 0), 1); return 1 - (1 - t) ** 3

def load_audio(path, start, end):
    wf = wave.open(path); sr = wf.getframerate(); ch = wf.getnchannels()
    wf.setpos(int(start * sr)); n = int((end - start) * sr)
    a = np.frombuffer(wf.readframes(n), dtype=np.int16).reshape(-1, ch).mean(1) / 32768
    return a, sr

def make_bg():
    y = np.linspace(0, 1, H)[:, None]
    top, bot = np.array([10, 12, 26]), np.array([24, 12, 40])
    g = (top * (1 - y) + bot * y)[:, :, None] if False else None
    arr = np.zeros((H, W, 3), np.float32)
    for c in range(3): arr[:, :, c] = top[c] * (1 - y) + bot[c] * y
    return arr

def orb(r, color):
    s = r * 2
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im); d.ellipse((r * .25, r * .25, s - r * .25, s - r * .25), fill=color + (150,))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r * .35))).astype(np.float32) / 255

BG = make_bg()
ORBS = [(orb(420, AMBER), .55, .30, .21, .13), (orb(480, (124, 58, 237)), .25, .68, .17, .11), (orb(300, (236, 72, 153)), .8, .82, .27, .19)]

def bg_frame(t):
    arr = BG.copy()
    for o, cx, cy, fx, fy in ORBS:
        h, w = o.shape[:2]
        x = int(cx * W + 110 * math.sin(t * fx * 2) - w / 2); y = int(cy * H + 90 * math.cos(t * fy * 2) - h / 2)
        x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + w, W), min(y + h, H)
        if x1 <= x0 or y1 <= y0: continue
        sub = o[y0 - y:y1 - y, x0 - x:x1 - x]
        a = sub[:, :, 3:4] * .55
        arr[y0:y1, x0:x1] = arr[y0:y1, x0:x1] * (1 - a) + sub[:, :, :3] * 255 * a
    return arr

def chunk_words(words):
    chunks, cur = [], []
    for w in words:
        cur.append(w)
        txt = " ".join(x["w"] for x in cur)
        if re.search(r"[.,?!]$", w["w"]) or len(cur) >= 4 or F_CAP.getlength(txt) > 820:
            chunks.append(cur); cur = []
    if cur: chunks.append(cur)
    return chunks

def layout(chunk):
    # wrap into lines max width 940
    lines, cur = [], []
    for w in chunk:
        test = " ".join(x["w"] for x in cur + [w])
        if cur and F_CAP.getlength(test) > 940: lines.append(cur); cur = [w]
        else: cur.append(w)
    lines.append(cur)
    return lines

def text_center(draw, y, text, font, fill, spacing=0):
    if spacing:
        total = sum(font.getlength(c) + spacing for c in text) - spacing
        x = (W - total) / 2
        for c in text:
            draw.text((x, y), c, font=font, fill=fill); x += font.getlength(c) + spacing
    else:
        draw.text(((W - font.getlength(text)) / 2, y), text, font=font, fill=fill)

def render(clip, words, audio_path, out):
    cid = clip["id"]
    fx = FIXES.get(cid, {})
    ws = []
    for i, w in enumerate(words):
        txt = fx.get(i, w["w"].strip())
        if txt: ws.append({"s": w["s"] + INTRO, "e": w["e"] + INTRO, "w": txt})
    chunks = chunk_words(ws)
    a, sr = load_audio(audio_path, clip["start"], clip["end"])
    dur = INTRO + len(a) / sr + TAIL
    nfr = int(dur * FPS)
    speaker = SPEAKER.get(cid, "Tyler Sheridan")
    title_lines = clip["title"].split("\n")
    NB = 40; smooth = np.zeros(NB)
    edges = np.geomspace(90, 7000, NB + 1)
    freqs = np.fft.rfftfreq(2048, 1 / sr)
    band_idx = [(np.searchsorted(freqs, edges[i]), max(np.searchsorted(freqs, edges[i + 1]), np.searchsorted(freqs, edges[i]) + 1)) for i in range(NB)]
    win = np.hanning(2048)
    proc = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                             "-ss", str(clip["start"]), "-t", str(clip["end"] - clip["start"]), "-i", audio_path,
                             "-filter_complex", f"[1:a]afade=t=in:d=0.15,afade=t=out:st={clip['end']-clip['start']-0.3}:d=0.3,adelay={int(INTRO*1000)},apad[a]",
                             "-map", "0:v", "-map", "[a]", "-shortest", "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
                             "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out], stdin=subprocess.PIPE)
    for f in range(nfr):
        t = f / FPS
        im = Image.fromarray(bg_frame(t).clip(0, 255).astype(np.uint8)).convert("RGBA")
        ov = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
        fade_all = 1 - ease((t - (dur - 0.5)) / 0.5)
        # header
        ha = int(255 * ease(t / 0.6) * fade_all)
        text_center(d, 150, "HEARTLAND LEADERSHIP  ·  2022", F_SMALL, AMBER + (ha,), spacing=4)
        # title: big centered during intro, then moves up & shrinks
        p = ease((t - INTRO + 0.2) / 0.6)
        scale = 1 - 0.45 * p
        ty0 = H / 2 - 140 * len(title_lines) / 2
        ty = ty0 * (1 - p) + 250 * p
        for li, line in enumerate(title_lines):
            lp = ease((t - li * 0.18) / 0.5)
            fsz = int(110 * scale)
            font = F_TITLE.font_variant(size=fsz)
            alpha = int(255 * lp * fade_all)
            y = ty + li * fsz * 1.12 + 40 * (1 - lp)
            col = WHITE if li == 0 else AMBER
            d.text(((W - font.getlength(line)) / 2, y), line, font=font, fill=col + (alpha,))
        # accent bar under title
        bw = int(160 * ease((t - 0.5) / 0.6))
        by = ty + len(title_lines) * int(110 * scale) * 1.12 + 20
        d.rounded_rectangle(((W - bw) / 2, by, (W + bw) / 2, by + 8), 4, fill=AMBER + (int(255 * fade_all),))
        # captions
        glow_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0)); gd = ImageDraw.Draw(glow_layer)
        for ci, ch in enumerate(chunks):
            c0 = ch[0]["s"] - 0.08
            c1 = chunks[ci + 1][0]["s"] - 0.08 if ci + 1 < len(chunks) else ch[-1]["e"] + 0.6
            if not (c0 <= t < c1): continue
            ep = ease((t - c0) / 0.15)
            lines = layout(ch)
            lh = 118; y0 = 980 - len(lines) * lh / 2 + 30 * (1 - ep)
            for li, line in enumerate(lines):
                widths = [F_CAP.getlength(w["w"]) for w in line]; sp = F_CAP.getlength(" ")
                x = (W - (sum(widths) + sp * (len(line) - 1))) / 2
                for w, wd in zip(line, widths):
                    if t >= w["e"]: col, al = WHITE, 255
                    elif t >= w["s"]: col, al = AMBER, 255
                    else: col, al = WHITE, 80
                    al = int(al * ep * fade_all)
                    pop = 0
                    if w["s"] <= t < w["s"] + 0.18: pop = math.sin((t - w["s"]) / 0.18 * math.pi) * 10
                    yy = y0 + li * lh - pop
                    d.text((x, yy), w["w"], font=F_CAP, fill=col + (al,))
                    if col == AMBER: gd.text((x, yy), w["w"], font=F_CAP, fill=AMBER + (al,))
                    x += wd + sp
        if glow_layer.getbbox():
            im = Image.alpha_composite(im, glow_layer.filter(ImageFilter.GaussianBlur(18)))
        # spectrum bars
        at = t - INTRO
        si = int(at * sr)
        if 0 <= si < len(a) - 2048:
            mag = np.abs(np.fft.rfft(a[si:si + 2048] * win))
            lv = np.array([mag[i0:i1].mean() for i0, i1 in band_idx])
            lv = np.clip((20 * np.log10(lv + 1e-6) + 20) / 45, 0, 1)
        else: lv = np.zeros(NB)
        smooth = np.maximum(lv, smooth * 0.82)
        bwid, gap = 14, 9; total = NB * bwid + (NB - 1) * gap; x0 = (W - total) / 2; cy = 1460
        for i in range(NB):
            hgt = 6 + smooth[i] * 150
            al = int(220 * fade_all * ease(t / 0.8))
            mix = i / NB; col = tuple(int(AMBER[k] * (1 - mix) + (236, 72, 153)[k] * mix) for k in range(3))
            d.rounded_rectangle((x0 + i * (bwid + gap), cy - hgt / 2, x0 + i * (bwid + gap) + bwid, cy + hgt / 2), 7, fill=col + (al,))
        # speaker + progress
        na = int(255 * ease((t - 0.8) / 0.6) * fade_all)
        text_center(d, 1650, speaker, F_NAME, WHITE + (na,))
        prog = min(max(at / (len(a) / sr), 0), 1)
        d.rounded_rectangle((140, 1740, W - 140, 1746), 3, fill=(255, 255, 255, int(50 * fade_all)))
        if prog > 0: d.rounded_rectangle((140, 1740, 140 + (W - 280) * prog, 1746), 3, fill=AMBER + (int(255 * fade_all),))
        im = Image.alpha_composite(im, ov).convert("RGB")
        proc.stdin.write(im.tobytes())
    proc.stdin.close(); proc.wait()

if __name__ == "__main__":
    clips = json.load(open(sys.argv[1])); words = json.load(open(sys.argv[2]))
    only = sys.argv[5:] or None
    for c in clips:
        if only and c["id"] not in only: continue
        render(c, words[c["id"]], sys.argv[3], f"{sys.argv[4]}/{c['id']}.mp4"); print("done", c["id"], flush=True)
