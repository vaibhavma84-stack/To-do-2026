"""Draw the app icons (run: python3 tools/make_icons.py). Needs Pillow."""
from PIL import Image, ImageDraw

def icon(size):
    s = 4  # draw large, then shrink, for smooth edges
    W = size * s
    img = Image.new("RGB", (W, W))
    top, bottom = (22, 150, 160), (10, 92, 112)
    d = ImageDraw.Draw(img)
    for y in range(W):
        t = y / (W - 1)
        d.line([(0, y), (W, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(top, bottom)))
    c, r, lw = W / 2, W * 0.30, W * 0.055
    d.ellipse([c - r, c - r, c + r, c + r], outline="white", width=round(lw))
    pts = [(c - r * 0.45, c + r * 0.02), (c - r * 0.08, c + r * 0.38), (c + r * 0.52, c - r * 0.36)]
    d.line(pts, fill="white", width=round(lw * 1.15), joint="curve")
    for x, y in (pts[0], pts[-1]):
        h = lw * 0.57
        d.ellipse([x - h, y - h, x + h, y + h], fill="white")
    return img.resize((size, size), Image.LANCZOS)

for n in (180, 192, 512):
    icon(n).save(f"icons/icon-{n}.png", optimize=True)
