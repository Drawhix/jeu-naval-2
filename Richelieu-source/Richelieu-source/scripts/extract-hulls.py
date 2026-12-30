"""Découpe les fiches de barre de coque en trois calques transparents."""
import json
from pathlib import Path

import numpy as np
from PIL import Image

SRC = Path("/workspace/attachments")
OUT = Path("/workspace/public/ui/hulls")
OUT.mkdir(parents=True, exist_ok=True)

# Le second Surcouf (coque basse) est le sous-marin, pas encore jouable.
SHIPS = {
    "image_75c1cc88.png": "dunkerque",
    "image_9107da0e.png": "algerie",
    "image_33b8a4e1.png": "suffren",
    "image_87b4ce3b.png": "de-grasse",
    "image_a79cfddc.png": "la-galissonniere",
    "image_7a0ab830.png": "le-terrible",
    "image_fec8cfee.png": "le-fantasque",
    "image_114ced0b.png": "le-maille-breze",
    "image_3e08c799.png": "bretagne",
    "image_94e79665.png": "courbet",
    "image_d10f4a9.png": "duquesne",
    "image_136cc17f.png": "duguay-trouin",
    "image_c6814169.png": "jaguar",
    "image_9a215252.png": "bourrasque",
    "image_3cd098f4.png": "jurien-de-la-graviere",
    "image_b4bd0106.png": "le-hardi",
    "image_6915405e.png": "normandie",
    "image_8911bf2a.png": "emile-bertin",
    "image_32e88d44.png": "surcouf",
    "image_788510c9.png": "mogador",
    "image_281e153c.png": "bearn",
    "image_337fdae4.png": "lyon",
    "image_56c4113e.png": "strasbourg",
    "image_522cffbf.png": "bayard",
    "image_402971fa.png": "colbert",
    "image_1db1abcc.png": "saint-louis",
    "image_23576f51.png": "brest",
    "image_a78aaf68.png": "richelieu",
    "image_b5ca815a.png": "jean-bart",
    "image_cb437088.png": "gascogne",
    "image_ea550379.png": "clemenceau",
    "image_8079704f.png": "flandre",
    "image_14e46dfe.png": "joffre",
    "image_492813a0.png": "painleve",
    "image_752bf033.png": "amiral-lartigue",
}


def bands(a):
    row = np.convolve((a[..., 3] > 24).mean(1), np.ones(7) / 7, mode="same")
    on = row > 0.008
    cuts = []
    start = None
    for i, v in enumerate(on):
        if v and start is None:
            start = i
        if not v and start is not None:
            if i - start > 40:
                cuts.append((start, i))
            start = None
    if start is not None and len(a) - start > 40:
        cuts.append((start, len(a)))
    return cuts


def trim_bar(crop):
    row = (crop[..., 3] > 80).mean(1)
    start = None
    for i in range(len(row) - 1, int(len(row) * 0.5), -1):
        if row[i] > 0.5:
            start = i
        elif start is not None and row[i] < 0.18:
            break
    if start is None:
        return crop
    while start > 0 and row[start] > 0.4:
        start -= 1
    return crop[: max(12, start - 2)]


def extract(path):
    a = np.array(Image.open(path).convert("RGBA"))
    found = bands(a)
    if len(found) < 3:
        raise RuntimeError(f"{path.name}: {len(found)} bandes")
    found = found[:3]
    layers = [trim_bar(a[s:e]) for s, e in found]
    height = max(layer.shape[0] for layer in layers)
    width = max(layer.shape[1] for layer in layers)
    canvas = []
    for layer in layers:
        sheet = np.zeros((height, width, 4), np.uint8)
        sheet[height - layer.shape[0] :, : layer.shape[1]] = layer
        canvas.append(sheet)
    mask = np.zeros((height, width), bool)
    for layer in canvas:
        mask |= layer[..., 3] > 16
    ys, xs = np.where(mask)
    x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    cropped = []
    for layer in canvas:
        part = layer[y0:y1, x0:x1].copy()
        cropped.append(part)
    return cropped


def snap_dashes(base, cut1, cut2):
    """Ramène une coupe couleur sur le pointillé vertical le plus proche."""
    h, w = base.shape[:2]
    lum = base[..., :3].astype(np.int16).mean(2)
    alpha = base[..., 3]
    hits = []
    for x in range(6, w - 6):
        contrast = lum[:, x] - np.maximum(lum[:, x - 4], lum[:, x + 4])
        peak = (contrast > 12) & (alpha[:, x] > 30) & (lum[:, x] > 95)
        ys = np.where(peak)[0]
        if len(ys) < 7:
            continue
        runs = 1
        for i in range(1, len(ys)):
            if ys[i] > ys[i - 1] + 1:
                runs += 1
        span = int(ys[-1] - ys[0])
        low = int(np.sum(ys > h * 0.45))
        if runs >= 5 and span > int(h * 0.2) and low >= 4:
            hits.append((x, runs, span))
    groups, cur = [], []
    for item in hits:
        if cur and item[0] > cur[-1][0] + 2:
            groups.append(cur)
            cur = []
        cur.append(item)
    if cur:
        groups.append(cur)
    dashes = []
    for group in groups:
        if group[-1][0] - group[0][0] > 3:
            continue
        dashes.append(max(group, key=lambda t: (t[1], t[2])))

    def snap(old_px):
        near = [d for d in dashes if abs(d[0] - old_px) <= 60]
        if not near:
            near = [d for d in dashes if abs(d[0] - old_px) <= 80 and d[1] >= 10 and d[2] > h * 0.55]
        if not near:
            return old_px
        near.sort(key=lambda d: (abs(d[0] - old_px), -d[1]))
        return near[0][0]

    a = snap(round(cut1 * w)) / w
    b = snap(round(cut2 * w)) / w
    if b - a < 0.12:
        return cut1, cut2
    return a, b


def zones_of(base, water):
    """Coupe poupe | citadelle | proue sur les pointillés, une seule ligne d'eau."""
    rgb = base[..., :3].astype(int)
    al = base[..., 3]
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h, w = base.shape[:2]
    lo = int(h * 0.42)
    red = (al > 80) & (r > 150) & (r > g * 1.35) & (r > b * 1.25)
    blue = (al > 80) & (b > 110) & (b > r * 1.15) & (b > g * 0.8)
    cb = np.convolve(blue[lo:].mean(0), np.ones(7) / 7, mode="same")
    cr = np.convolve(red[lo:].mean(0), np.ones(7) / 7, mode="same")
    bx = np.where(cb > 0.01)[0]
    rx = np.where(cr > 0.01)[0]
    cut1 = float(bx[-1] / w) if len(bx) else 0.33
    cut2 = float(rx[0] / w) if len(rx) else 0.67
    if not (0.18 < cut1 < cut2 < 0.86) or cut2 - cut1 < 0.12:
        cut1, cut2 = 0.33, 0.67
    cut1, cut2 = snap_dashes(base, cut1, cut2)

    wa = water[..., 3].astype(float)
    row = np.convolve((wa > 28).mean(1), np.ones(5) / 5, mode="same")
    solid = np.where(row > 0.45)[0]
    if len(solid) == 0:
        solid = np.where(row > 0.12)[0]
    bot_i = int(solid[-1]) if len(solid) else int(h * 0.88)
    # remonte depuis la quille, en ignorant les mâts isolés
    top_i = bot_i
    gap = 0
    gap_ok = max(5, int(h * 0.045))
    y = bot_i
    while y > 0:
        y -= 1
        if row[y] > 0.055:
            top_i = y
            gap = 0
        else:
            gap += 1
            if gap > gap_ok:
                break
    top = max(0.08, top_i / h)
    bot = min(0.96, (bot_i + 1) / h)
    if bot - top < 0.2:
        top = max(0.12, bot - 0.42)
    span = [round(top, 4), round(top, 4), round(top, 4)]
    keel = [round(bot, 4), round(bot, 4), round(bot, 4)]
    return {"a": cut1, "b": cut2, "top": span, "bot": keel}


def main():
    index = {}
    for name, ship in SHIPS.items():
        layers = extract(SRC / name)
        meta = zones_of(layers[0], layers[2])
        for layer, kind in zip(layers, ("base", "green", "water")):
            Image.fromarray(layers[{"base": 0, "green": 1, "water": 2}[kind]]).save(OUT / f"{ship}-{kind}.png")
        index[ship] = meta
        print(f"{ship:24} {layers[0].shape[1]}x{layers[0].shape[0]}  zones {meta['a']:.3f} {meta['b']:.3f}")
    (OUT / "index.json").write_text(json.dumps(index, indent=2))


if __name__ == "__main__":
    main()
