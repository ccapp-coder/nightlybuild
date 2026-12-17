"""Put the print files on photos of the real blanks, at Printify's print-area size and spot.

Run after `node designs/render.mjs`:  python3 designs/mockups.py
Writes designs/mockups/<slug>.jpg (tee front, hoodie front, hoodie back) and overview.jpg.

The base photos are Printify's own mockups of the black Bella+Canvas 3001 tee and Gildan
18500 hoodie with the old print painted out. The print-area rectangles were measured from
where Printify drew the old art (canvas 4500 x 5400, scale 0.8971 tee / 0.5786 hoodie):
new art is placed at scale 1.0, x 0.5, y 0.5, the placement designs/README.md lists.
"""
import os, glob
from PIL import Image, ImageDraw, ImageFont
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT, BASES, MOCK = HERE + "/out/", HERE + "/mockups/bases/", HERE + "/mockups/"
# (left, top, width) of the 4500 x 5400 canvas on each 1200 x 1200 base photo, at scale 1.0
SPOTS = {
    "tee-black-front": (350, 352, 497),
    "hoodie-black-front": (372, 272, 437),
    "hoodie-black-back": (365, 380, 470),
}

def on_garment(base_name, art_path):
    base = Image.open(BASES + base_name + ".jpg").convert("RGB")
    left, top, w = SPOTS[base_name]
    h = round(w * 1.2)
    art = Image.open(art_path).convert("RGBA").resize((w, h), Image.LANCZOS)
    a = np.array(art).astype(float)
    region = np.array(base.crop((left, top, left + w, top + h))).astype(float)
    # Ink sits in the fabric: a little of the cotton's shading shows through the print.
    shade = region.mean(2, keepdims=True) / max(region.mean(), 1)
    ink = a[..., :3] * (0.88 + 0.12 * np.clip(shade, 0.6, 1.4))
    alpha = a[..., 3:4] / 255 * 0.96
    mixed = region * (1 - alpha) + ink * alpha
    base.paste(Image.fromarray(mixed.clip(0, 255).astype("uint8")), (left, top))
    return base

def label(img, text):
    d = ImageDraw.Draw(img)
    try:
        f = ImageFont.truetype("DejaVuSansMono.ttf", 22)
    except OSError:
        f = ImageFont.load_default()
    d.text((20, img.height - 40), text, fill=(90, 90, 90), font=f)
    return img

def check_edges(margin=24):
    """Printify crops at the canvas edge: fail if any print file has ink near an edge."""
    bad = []
    for f in sorted(glob.glob(OUT + "*.png")):
        a = np.array(Image.open(f).getchannel("A"))
        if (a[:margin] > 8).any() or (a[-margin:] > 8).any() or (a[:, :margin] > 8).any() or (a[:, -margin:] > 8).any():
            bad.append(os.path.basename(f))
    if bad:
        raise SystemExit("Art touches the canvas edge (Printify would crop it):\n  " + "\n  ".join(bad))

def main():
    import json
    check_edges()
    designs = json.load(open(OUT + "designs.json"))
    tiles = []
    for d in designs:
        art = lambda side: f"{OUT}{d['slug']}_{side}_ondark.png"
        if d["back"]:
            # Hoodie: the small prompt mark in front, the line across the back.
            shots = [on_garment("tee-black-front", art("front")),
                     on_garment("hoodie-black-front", f"{OUT}prompt_hoodiefront_ondark.png"),
                     on_garment("hoodie-black-back", art("back"))]
        else:
            shots = [on_garment("tee-black-front", art("front")), on_garment("hoodie-black-front", art("hoodiefront"))]
        panel = Image.new("RGB", (600 * len(shots), 640), "white")
        for i, s in enumerate(shots):
            panel.paste(s.resize((600, 600), Image.LANCZOS), (600 * i, 0))
        label(panel, d["title"])
        panel.save(f"{MOCK}{d['slug']}.jpg", quality=84)
        tiles.append(shots[0].crop((150, 90, 1050, 990)).resize((450, 450), Image.LANCZOS))
    def sheet(items, name):
        cols = 6
        rows = (len(items) + cols - 1) // cols
        out = Image.new("RGB", (cols * 450, rows * 450), "white")
        for i, t in enumerate(items):
            out.paste(t, ((i % cols) * 450, (i // cols) * 450))
        out.save(MOCK + name, quality=84)
    new = [t for t, d in zip(tiles, designs) if not d.get("replaces")]
    refresh = [t for t, d in zip(tiles, designs) if d.get("replaces")]
    sheet(new, "overview.jpg")
    sheet(refresh, "overview-refresh.jpg")
    print(f"{len(designs)} mockups and overview.jpg in designs/mockups/")

if __name__ == "__main__":
    main()
