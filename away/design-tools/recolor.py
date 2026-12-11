"""Cut out the neutral gray master renders and recolor them into every finish.

Masters are light-gray plastic on a flat magenta (#FF00FF) background. Because the
plastic is neutral, its green channel is a clean luminance map and magenta has no
green, so G / alpha recovers the shading even on anti-aliased edges.

usage: python3 recolor.py <masters dir> <out dir>             (one PNG per part, sheen and color, for mockups)
       python3 recolor.py <masters dir> <Assets.xcassets/Plastic> --layers   (app assets)
"""
import sys, os
import numpy as np
from PIL import Image

PALETTE = {  # diffuse color of each plastic at mid-tone
    "black": "#2B2927", "white": "#F2F0EA", "almond": "#E2D3B4", "red": "#B3222A",
    "teal": "#5EA69E", "cream": "#EFE5CF", "walnut": "#6E4B2F",
}
SIZES = {"plate": 1600, "key": 480, "handset": 420, "handsetback": 420}  # output width in px

def hexrgb(h): return np.array([int(h[i:i+2], 16) for i in (1, 3, 5)], float) / 255

def cutout(path):
    a = np.asarray(Image.open(path).convert("RGB"), float) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    magenta = np.clip(np.minimum(r, b) - g, 0, 1)          # 0 on plastic, ~1 on background
    alpha = np.clip(1 - (magenta - 0.08) / 0.5, 0, 1)
    lum = np.where(alpha > 0.02, np.clip(g / np.maximum(alpha, 1e-3), 0, 1), 0)
    ys, xs = np.where(alpha > 0.5)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return lum[y0:y1, x0:x1], alpha[y0:y1, x0:x1]

def tint(lum, alpha, color):
    mid = np.percentile(lum[alpha > 0.9], 50)               # the master's typical tone
    c = hexrgb(color)
    L = lum[..., None]
    shade = c * np.clip(L / mid, 0, 1)                         # shadows: darken the color
    lift = c + (1 - c) * np.clip((L - mid) / (1 - mid), 0, 1)  # highlights: toward white (keeps gloss)
    rgb = np.where(L <= mid, shade, lift)
    return np.dstack([rgb, alpha])

if __name__ == "__main__" and len(sys.argv) > 3 and sys.argv[3] == "--layers":
    pass
elif __name__ == "__main__":
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    for part, width in SIZES.items():
        for sheen in ("gloss", "satin"):
            lum, alpha = cutout(os.path.join(src, f"{part}-{sheen}.png"))
            for name, color in PALETTE.items():
                img = Image.fromarray((tint(lum, alpha, color) * 255).astype("uint8"), "RGBA")
                h = round(img.height * width / img.width)
                img.resize((width, h), Image.LANCZOS).save(os.path.join(out, f"{part}-{sheen}-{name}.png"), optimize=True)
    print("done")


def layers(src, out):
    """App assets: per part and sheen, a gray `shade` layer (tinted at runtime with
    colorMultiply) and a white `gloss` layer drawn on top. color*shade, then white at
    `gloss` alpha, equals tint() above for any color, so the app needs no per-color art."""
    import json
    scale = {"plate": 2, "key": 3, "handset": 3, "handsetback": 3}
    widths = {"plate": 1600, "key": 312, "handset": 420, "handsetback": 420}
    for part in scale:
        for sheen in ("gloss", "satin"):
            lum, alpha = cutout(os.path.join(src, f"{part}-{sheen}.png"))
            mid = np.percentile(lum[alpha > 0.9], 50)
            shade = np.clip(lum / mid, 0, 1)
            gloss = np.clip((lum - mid) / (1 - mid), 0, 1) * alpha
            for layer, (v, a) in {"shade": (shade, alpha), "gloss": (np.ones_like(lum), gloss)}.items():
                img = Image.fromarray((np.dstack([v, a]) * 255).astype("uint8"), "LA")
                w = widths[part]; img = img.resize((w, round(img.height * w / img.width)), Image.LANCZOS)
                name = f"plastic-{part}-{sheen}-{layer}"
                d = os.path.join(out, name + ".imageset"); os.makedirs(d, exist_ok=True)
                img.save(os.path.join(d, f"{name}@{scale[part]}x.png"), optimize=True)
                json.dump({"images": [{"idiom": "universal", "filename": f"{name}@{scale[part]}x.png", "scale": f"{scale[part]}x"}],
                           "info": {"author": "xcode", "version": 1}}, open(os.path.join(d, "Contents.json"), "w"), indent=2)


if __name__ == "__main__" and len(sys.argv) > 3 and sys.argv[3] == "--layers":
    layers(sys.argv[1], sys.argv[2]); print("layers done")
