"""Collect everything the presentation shows from files that are already in the repository.

Nothing is computed with a model. Numbers come from README.md, pictures from photos/.
Writes only to docs/presentation/. Needs numpy and pillow.
`--shots` also draws the scene thumbnails and the cover. It needs Playwright and Microsoft Edge.
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "presentation"
README = (ROOT / "README.md").read_text(encoding="utf-8")

# Panels of photos/image-1.png: top edge of every row, left edge of every column, size
ROWS = [82, 397, 711, 1026, 1340, 1655, 1969, 2283, 2598]
NAMES = ["leather_1", "leather_2", "leather_good", "bottle_1", "bottle_2", "bottle_good", "transistor_1", "transistor_2", "transistor_good"]
PHOTO, HEAT, MASK, SIZE = 10, 386, 763, 277
# Panels of photos/image.png
DEPTH_ROWS, DEPTH_COLS, DEPTH_SIZE = [78, 447, 816, 1185, 1554], [10, 505], (454, 340)
GRID = 16                   # DINOv2 looks at 224 x 224 pixels in patches of 14
SEEN = 224 / 256            # it resizes the photo to 256 and keeps the centre


def write(name, obj):
    path = OUT / "data" / f"{name}.js"
    path.write_text(f"DECK.data({json.dumps(name)}, {json.dumps(obj, separators=(',', ':'))});\n", encoding="utf-8", newline="\n")
    print(path.relative_to(ROOT), f"{path.stat().st_size / 1e3:.0f} KB")


def found(pattern):
    m = re.search(pattern, README)
    if not m:
        raise SystemExit(f"README.md has no match for {pattern}")
    return m.groups()


def numbers():
    out = {"categories": {}}
    for cat in ["Leather", "Bottle", "Transistor"]:
        train, test, auroc = found(rf"\*\*{cat}\*\* \| (\d+) Images \| (\d+) Images \| [^|]+ \| \*\*([\d.]+)\*\*")
        out["categories"][cat.lower()] = {"train": int(train), "test": int(test), "auroc": float(auroc)}
    cats = out["categories"].values()
    for c in cats:
        c["percent"] = 100 * c["auroc"]
    out["train"], out["test"] = sum(c["train"] for c in cats), sum(c["test"] for c in cats)
    tested, types = found(r"MVTec-AD, (\d+) of (\d+) categories")
    out["other_types"] = int(types) - int(tested)
    out["squares"], out["unseen"] = GRID ** 2, 100 * (1 - SEEN ** 2)
    out["mean_auroc"] = float(found(r"\*\*Mean System Performance\*\* \|.*\*\*([\d.]+)\*\*")[0])
    abs_rel = float(found(r"\(AbsRel\):\*\* ([\d.]+)")[0])
    out["depth"] = {"abs_rel": abs_rel, "percent": 100 * abs_rel, "images": int(found(r"\*\*Dataset Split Used:\*\* (\d+)")[0])}
    return out


def jet():
    v = np.arange(256) / 255 * 4
    return np.stack([np.clip(np.minimum(v - a, b - v), 0, 1) for a, b in [(1.5, 4.5), (.5, 3.5), (-.5, 2.5)]], -1) * 255


def distances(photo, overlay):
    """The figure shows half photo and half colour map. Take the photo away and read the colour of every patch."""
    colour = np.clip(2 * overlay.astype(float) - photo, 0, 255)
    at = ((np.arange(GRID) + .5) / GRID * SIZE).astype(int)
    c = np.stack([[colour[y - 1:y + 2, x - 1:x + 2].mean((0, 1)) for x in at] for y in at])
    return ((c[:, :, None] - jet()) ** 2).sum(-1).argmin(-1) / 255


def loops(mask):
    """Outlines of a black and white picture as closed lines, 0..1"""
    m = np.pad(mask, 1)
    nxt = {}
    for y, x in np.argwhere(m):
        if not m[y - 1, x]: nxt.setdefault((x, y), []).append((x + 1, y))
        if not m[y, x + 1]: nxt.setdefault((x + 1, y), []).append((x + 1, y + 1))
        if not m[y + 1, x]: nxt.setdefault((x + 1, y + 1), []).append((x, y + 1))
        if not m[y, x - 1]: nxt.setdefault((x, y + 1), []).append((x, y))
    out = []
    while nxt:
        start = p = next(iter(nxt)); line = []
        while p in nxt:
            q = nxt[p].pop()
            if not nxt[p]: del nxt[p]
            line.append(p); p = q
            if p == start: break
        if len(line) > 30:
            a = np.array(line, float) - 1
            k = np.ones(7) / 7                                       # soften the pixel stairs
            a = np.stack([np.convolve(np.r_[c[-3:], c, c[:3]], k, "valid") for c in a.T], 1)
            out.append(np.round(a[::3] / len(mask), 4).tolist())
    return out


def parts():
    fig = np.array(Image.open(ROOT / "photos" / "image-1.png").convert("RGB"))
    out = {}
    for name, y in zip(NAMES, ROWS):
        photo, overlay, mask = [fig[y:y + SIZE, x:x + SIZE] for x in (PHOTO, HEAT, MASK)]
        mask = mask[:, :, 0] > 127
        Image.fromarray(photo).save(OUT / "img" / f"{name}.jpg", quality=95, subsampling=0)
        edge = ((1 - SEEN) / 2 + np.arange(GRID + 1) / GRID * SEEN) * SIZE
        e = edge.round().astype(int)
        touch = [[int(mask[e[r]:e[r + 1], e[c]:e[c + 1]].any()) for c in range(GRID)] for r in range(GRID)]
        out[name] = {"heat": np.round(distances(photo, overlay), 3).tolist(), "touch": touch, "outline": loops(mask)}
    return out


def depth():
    fig = np.array(Image.open(ROOT / "photos" / "image.png").convert("RGB"))
    w, h = DEPTH_SIZE
    out = []
    for i, y in enumerate(DEPTH_ROWS):
        black, drawn = [fig[y + 2:y + h - 2, x + 2:x + w - 2] for x in DEPTH_COLS]
        Image.fromarray(drawn).save(OUT / "img" / f"depth_{i + 1}.jpg", quality=92)
        lit = np.argwhere(black.any(-1))
        out.append({"w": w - 4, "h": h - 4, "max": int(black.max()), "lit": len(lit), "pixels": (w - 4) * (h - 4),
                    "specks": [[int(x), int(yy), *map(int, black[yy, x])] for yy, x in lit]})
    return out


def shots():
    from playwright.sync_api import sync_playwright
    best = {1: 1, 2: 0, 3: 1, 4: 2, 5: 1, 6: 1, 7: 1, 8: 0, 9: 1, 10: 2, 11: 1, 12: 1, 13: 1}
    (OUT / "img" / "thumbs").mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge")
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        page.goto((OUT / "index.html").as_uri())
        page.wait_for_function("window.DECK && DECK.ready")
        page.add_style_tag(content="#ruler, #ask { display: none !important }")
        for scene, step in best.items():
            page.evaluate(f"location.hash = '#{scene}.{step}'")
            page.wait_for_timeout(150)
            shot = OUT / "img" / "thumbs" / f"{scene:02d}.jpg"
            page.screenshot(path=shot, type="jpeg", quality=88)
            if scene == 5:
                Image.open(shot).crop((0, 30, 1280, 670)).save(OUT / "cover.jpg", quality=90)
            Image.open(shot).resize((480, 270), Image.LANCZOS).save(shot, quality=82)
        browser.close()


if __name__ == "__main__":
    for d in ["data", "img"]:
        (OUT / d).mkdir(parents=True, exist_ok=True)
    n, p, d = numbers(), parts(), depth()
    n["depth"]["brightest"] = max(x["max"] for x in d)
    write("numbers", n); write("parts", p); write("depth", d)
    if "--shots" in sys.argv:
        shots()
