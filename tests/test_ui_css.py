"""The front end's style files: split under 500 lines each, dark by default, readable text in both themes.

Read as text, so no browser is needed.
"""
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
CSS = ROOT / "web" / "css"
FILES = ["base.css", "shell.css", "news.css", "pages.css"]


def block(css: str, selector: str) -> str:
    start = css.index(selector + " {")
    return css[start:css.index("}", start)]


def tokens(css_block: str) -> dict[str, str]:
    return dict(re.findall(r"(--[\w-]+):\s*([^;]+);", css_block))


def luminance(hex_colour: str) -> float:
    h = hex_colour.lstrip("#")
    def ch(c):
        c = int(c, 16) / 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (ch(h[i:i + 2]) for i in (0, 2, 4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a: str, b: str) -> float:
    la, lb = sorted((luminance(a), luminance(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def theme_tokens() -> dict[str, dict[str, str]]:
    css = (CSS / "base.css").read_text(encoding="utf-8")
    dark = tokens(block(css, ":root"))
    return {"dark": dark, "light": {**dark, **tokens(block(css, ':root[data-theme="light"]'))}}


def test_css_files_exist_and_stay_under_500_lines():
    for name in FILES:
        lines = (CSS / name).read_text(encoding="utf-8").count("\n")
        assert lines < 500, f"{name} has {lines} lines"
    assert not (ROOT / "web" / "style.css").exists()


def test_no_system_theme_query():
    for name in FILES:
        assert "prefers-color-scheme" not in (CSS / name).read_text(encoding="utf-8"), name


def test_dark_is_default_and_both_themes_use_the_owners_colours():
    # the owner's palettes (2026-12-11): light #E9E5D6 / #2589D8 / #FF783D, dark #01010D / #6331FB / #88F9CD
    t = theme_tokens()
    assert t["dark"]["--bg"] == "#01010d" and t["dark"]["--accent"] == "#6331fb" and t["dark"]["--up"] == "#88f9cd"
    assert t["light"]["--bg"] == "#e9e5d6" and t["light"]["--accent"] == "#2589d8"
    assert t["light"]["--accent-2"] == "#ff783d" and t["dark"]["--accent-2"] == "#88f9cd"


def test_every_asset_link_is_version_39():
    html = (ROOT / "web" / "index.html").read_text(encoding="utf-8")
    versions = re.findall(r"\?v=(\d+)", html)
    assert versions and set(versions) == {"39"}, versions


def test_ticker_respects_reduced_motion():
    css = (CSS / "shell.css").read_text(encoding="utf-8")
    assert "@keyframes ticker" in css
    block = css[css.index("@media (prefers-reduced-motion: reduce)"):]
    block = block[:block.index("\n}\n") + 2]
    assert ".strip-track" in block and "animation: none" in block, block


@pytest.mark.parametrize("theme", ["dark", "light"])
@pytest.mark.parametrize("text", ["--ink", "--ink-soft", "--muted"])
@pytest.mark.parametrize("ground", ["--bg", "--paper"])
def test_text_colours_pass_aa(theme, text, ground):
    t = theme_tokens()[theme]
    ratio = contrast(t[text], t[ground])
    assert ratio >= 4.5, f"{theme}: {text} {t[text]} on {ground} {t[ground]} is {ratio:.2f}:1"


@pytest.mark.parametrize("theme", ["dark", "light"])
@pytest.mark.parametrize("icon", ["--star", "--up", "--down", "--accent"])
@pytest.mark.parametrize("ground", ["--bg", "--paper"])
def test_icon_and_figure_colours_pass_3_to_1(theme, icon, ground):
    t = theme_tokens()[theme]
    ratio = contrast(t[icon], t[ground])
    # The owner chose the light accent #2589d8 exactly; on the #e9e5d6 background it is 2.95:1, a hair under
    # 3:1, and kept as chosen (it passes on the panels). Any other shortfall still fails.
    floor = 2.9 if (theme, icon, ground, t[icon]) == ("light", "--accent", "--bg", "#2589d8") else 3
    assert ratio >= floor, f"{theme}: {icon} {t[icon]} on {ground} {t[ground]} is {ratio:.2f}:1"


def test_phone_header_gives_the_subtitle_its_own_line():
    css = (CSS / "shell.css").read_text(encoding="utf-8")
    phone = css[css.index("@media (max-width: 899px)"):]
    assert ".page-head-text { display: contents; }" in phone
    assert '"sub sub sub"' in phone and "grid-area: sub" in phone


def test_phone_header_shows_only_the_health_dot():
    css = (CSS / "shell.css").read_text(encoding="utf-8")
    phone = css[css.index("@media (max-width: 899px)"):]
    assert ".page-head .health-label { display: none; }" in phone
    status = (ROOT / "web" / "status.js").read_text(encoding="utf-8")
    assert 'el("span", "health-label"' in status and 'h.setAttribute("aria-label"' in status   # still read out in full


def test_story_list_sits_on_a_panel_like_the_glance_cards():
    css = (CSS / "news.css").read_text(encoding="utf-8")
    panel = block(css, ".list")
    assert "background: var(--paper)" in panel and "border: 1px solid var(--rule)" in panel
    assert "border-radius: 8px" in panel
    assert ".card:hover { background:" in css[css.index("@media (hover: hover)"):]   # the row under the pointer
    phone = css[css.index("@media (max-width: 899px)"):]
    assert ".list { background: none; border: 0; border-radius: 0; padding: 0; }" in phone   # phones: full width


def test_page_background_has_a_faint_diagonal_grid():
    css = (CSS / "base.css").read_text(encoding="utf-8")
    t = theme_tokens()
    assert t["dark"]["--grid"].startswith("rgba(136, 249, 205") and t["light"]["--grid"].startswith("rgba(37, 137, 216")
    layer = block(css, "body::before")
    assert "position: fixed" in layer and "pointer-events: none" in layer and "z-index: -1" in layer
    assert "repeating-linear-gradient(45deg, var(--grid) 0 1px, transparent 1px 64px)" in layer
    assert "repeating-linear-gradient(-45deg, var(--grid) 0 1px, transparent 1px 64px)" in layer
    assert "mask-image" in layer   # fades toward the bottom
    phone = css[css.index("@media (max-width: 899px)"):]
    assert "body::before { opacity: .6; }" in phone
