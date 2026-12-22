"""The presentation shows the numbers of the project and works from disk without a network.

    python -m pytest tests/test_presentation.py
"""
import importlib.util
import json
import re
import subprocess
from pathlib import Path

import numpy as np
import pytest

ROOT = Path(__file__).resolve().parents[1]
DECK = ROOT / "docs" / "presentation"
HTML = (DECK / "index.html").read_text(encoding="utf-8")
spec = importlib.util.spec_from_file_location("build", ROOT / "scripts" / "build_presentation.py")
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)


def data(name):
    t = (DECK / "data" / f"{name}.js").read_text(encoding="utf-8")
    return json.loads(t[t.index(", ") + 2:t.rindex(")")])


N, PARTS, DEPTH = data("numbers"), data("parts"), data("depth")
BROKEN = [k for k, v in PARTS.items() if v["outline"]]


def test_numbers_match_the_readme():
    now = build.numbers()
    now["depth"]["brightest"] = N["depth"]["brightest"]
    assert now == N


def test_numbers_match_the_notebook_output():
    """The outputs were removed from the notebook later, but they are still in the history."""
    try:
        raw = subprocess.check_output(["git", "show", "f7ce64f:visual_context_applications.ipynb"], cwd=ROOT, stderr=subprocess.DEVNULL)
    except (OSError, subprocess.CalledProcessError):
        pytest.skip("no git history")
    text = "".join("".join(o.get("text", "")) for c in json.loads(raw)["cells"] for o in c.get("outputs", []))
    assert [float(x) for x in re.findall(r"^AUROC: ([\d.]+)", text, re.M)] == [c["auroc"] for c in N["categories"].values()]
    assert float(re.search(r"Mean AUROC across categories: ([\d.]+)", text)[1]) == N["mean_auroc"]
    assert float(re.search(r"Mean AbsRel Error: ([\d.]+)", text)[1]) == N["depth"]["abs_rel"]


def test_the_depth_photos_are_black():
    fig = np.array(build.Image.open(ROOT / "photos" / "image.png").convert("RGB"))
    w, h = build.DEPTH_SIZE
    brightest = [int(fig[y + 2:y + h - 2, 12:8 + w].max()) for y in build.DEPTH_ROWS]
    assert max(brightest) == N["depth"]["brightest"] == 1
    assert len(DEPTH) == 5


def test_claims_about_the_nine_parts():
    assert len(PARTS) == 9 and len(BROKEN) == 6                              # "Six of nine were broken"
    miss = []
    for k in BROKEN:
        heat = np.array(PARTS[k]["heat"])
        if not np.array(PARTS[k]["touch"])[np.unravel_index(heat.argmax(), heat.shape)]:
            miss.append(k)
    assert miss == ["transistor_1"]                                          # "In the other five, it pointed at the defect"
    good, bad = [np.array(PARTS[k]["heat"]) for k in ("transistor_good", "transistor_2")]
    assert (good > .5).sum() > 10 * (bad > .5).sum()                         # "The messy one is good"


def test_heat_is_read_back_from_the_figure():
    """Half photo plus half colour map must give the picture in the figure again."""
    fig = np.array(build.Image.open(ROOT / "photos" / "image-1.png").convert("RGB")).astype(float)
    at = ((np.arange(16) + .5) / 16 * build.SIZE).astype(int)
    for name, y in zip(build.NAMES, build.ROWS):
        photo, overlay = [fig[y:y + build.SIZE, x:x + build.SIZE][np.ix_(at, at)] for x in (build.PHOTO, build.HEAT)]
        again = photo / 2 + build.jet()[(np.array(PARTS[name]["heat"]) * 255).round().astype(int)] / 2
        assert np.abs(again - overlay).mean() < 3, name


def test_no_result_is_typed_into_the_page():
    body = re.sub(r"<svg.*?</svg>|<code.*?</code>|<aside.*?</aside>|<!--.*?-->|<script.*?</script>", "", HTML[HTML.index("<main"):HTML.index("</main>")], flags=re.S)
    for text in re.findall(r">([^<>]*\d[^<>]*)<", body):
        rest = re.sub(r"CC BY-NC-SA 4\.0|V2|255|github\.com/artyz1200-hub/", "", text.replace("&nbsp;", " "))
        assert not re.search(r"\d", rest), text


def test_the_page_loads_nothing_from_the_network():
    for f in [DECK / "index.html", *DECK.glob("css/*.css"), *DECK.glob("js/*.js")]:
        assert not re.search(r"""(<script[^>]+src|<link[^>]+href|<img[^>]+src|@import|url\()\s*=?\s*["']?\s*(https?:)?//""", f.read_text(encoding="utf-8")), f.name
    assert sum(p.stat().st_size for p in DECK.rglob("*") if p.is_file()) < 15e6


def test_numbers_on_the_screen():
    api = pytest.importorskip("playwright.sync_api")
    bad = []
    with api.sync_playwright() as p:
        try:
            browser = p.chromium.launch(channel="msedge")
        except api.Error:
            pytest.skip("Microsoft Edge is not installed")
        page = browser.new_context(offline=True).new_page()
        page.on("pageerror", lambda e: bad.append(str(e)))
        page.on("console", lambda m: bad.append(m.text) if m.type == "error" else None)
        page.goto((DECK / "index.html").as_uri() + "#5.2")
        page.wait_for_function("window.DECK && DECK.ready", timeout=30000)
        shown = dict(page.evaluate("[...document.querySelectorAll('[data-n]')].map(e => [e.dataset.n, e.textContent])"))
        caught, limit = page.inner_text("#s5 .caught"), int(page.input_value("#gate"))
        page.evaluate("location.hash = '#11.0'")
        page.wait_for_timeout(100)
        chips = page.evaluate("[...document.querySelectorAll('#s11 .chip b')].map(e => e.textContent)")
        browser.close()
    assert not bad
    cats = {"leather": (245, 124, "100%"), "bottle": (209, 83, "100%"), "transistor": (213, 100, "93%")}
    want = {f"categories.{k}.{f}": v for k, c in cats.items() for f, v in zip(["train|int", "test|int", "percent|%"], map(str, c))}
    want |= {"train|int": "667", "test|int": "307", "squares|int": "256", "other_types|int": "12", "unseen|%": "23%", "depth.percent|%": "146%", "depth.images|int": "100", "depth.brightest|int": "1"}
    assert shown == want
    heat, touch = np.array(PARTS["bottle_1"]["heat"]), np.array(PARTS["bottle_1"]["touch"])
    over = heat > limit / 100
    assert [int(x) for x in re.findall(r"\d+", caught)] == [over.sum(), 256, (over & (touch == 1)).sum()]
    x = np.float32(.8)
    assert chips == ["0.80", str(np.uint8(x)), str(np.uint8(np.round(x * 255)))]
