"""The app shell in web/index.html: sidebar, data strip, page header, phone tab bar and chips.

Read as text (no browser), like test_market_pages_listed.py.
"""
import re
from pathlib import Path

from test_market_pages_listed import price_pages

ROOT = Path(__file__).resolve().parent.parent
NEWS_VIEWS = ["today", "world", "business", "markets", "asia", "tech", "saved", "following"]


def html() -> str:
    return (ROOT / "web" / "index.html").read_text(encoding="utf-8")


def inside(text: str, marker: str, end: str) -> str:
    start = text.index(marker)
    return text[start:text.index(end, start)]


def side_nav() -> str:
    return inside(html(), 'id="side-nav"', "</nav>")


def test_sidebar_lists_every_page_once():
    views = re.findall(r'data-view="(\w+)"', side_nav())
    assert sorted(views) == sorted(price_pages() + NEWS_VIEWS), views


def test_news_items_in_shortcut_order():
    views = [v for v in re.findall(r'data-view="(\w+)"', side_nav()) if v in NEWS_VIEWS]
    assert views == NEWS_VIEWS


def test_tabbar_has_four_tabs():
    assert re.findall(r'data-tab="(\w+)"', inside(html(), 'id="tabbar"', "</nav>")) == \
        ["summary", "markets", "news", "saved"]


def test_shell_ids_present():
    for id_ in ("strip", "page-title", "page-sub", "market-chips", "news-chips"):
        assert html().count(f'id="{id_}"') == 1, id_


def test_old_header_and_developer_text_gone():
    for gone in ('class="masthead"', 'id="market-tabs"', "feeds.json", "◐"):
        assert gone not in html(), gone


def test_strip_script_loaded_in_order():
    order = re.findall(r'<script src="/static/([\w-]+)\.js', html())
    want = ["strip-data", "strip", "summary", "app"]
    assert all(w in order for w in want), order
    assert [order.index(w) for w in want] == sorted(order.index(w) for w in want), order


def test_holdings_lock_loads_between_holdings_and_summary():
    # summary.js names holdUnfold and holdRelock (holdings-lock.js) as it loads; the lock uses holdings.js at run time
    order = re.findall(r'<script src="/static/([\w-]+)\.js', html())
    want = ["holdings", "holdings-lock", "summary"]
    assert [order.index(w) for w in want] == sorted(order.index(w) for w in want), order
    lock = (ROOT / "web" / "holdings-lock.js").read_text(encoding="utf-8")
    for fn in ("function holdAsk(", "function holdRelock(", "function holdUnfold(", "let holdPass"):
        assert fn in lock, fn
    assert "function holdAsk(" not in (ROOT / "web" / "holdings.js").read_text(encoding="utf-8")


def test_news_glance_column():
    for id_ in ("glance", "glance-list", "search", "source", "hide-read", "read-all"):
        assert html().count(f'id="{id_}"') == 1, id_


def test_etf_chart_marks_newest_day():
    assert "newest on the right" in (ROOT / "web" / "etf.js").read_text(encoding="utf-8")


def test_summary_links_status_and_shortcuts_on_the_phone():
    assert 'id="sum-links"' in html()


def test_iphone_safe_areas_take_effect():
    # env(safe-area-inset-*) is 0 on iOS unless the viewport covers the whole screen
    assert re.search(r'<meta name="viewport" content="[^"]*viewport-fit=cover', html())
    shell = (ROOT / "web" / "css" / "shell.css").read_text(encoding="utf-8")
    assert "safe-area-inset-top" in shell and "safe-area-inset-bottom" in shell


def test_sidebar_toggle_button():
    side = inside(html(), '<aside id="side"', "</aside>")
    head = inside(side, 'class="side-head"', "</div>")
    btn = re.search(r'<button id="side-toggle"[^>]*>', head)   # in front of the logo, inside the sidebar
    assert btn and 'aria-controls="side"' in btn.group(0) and 'aria-expanded="true"' in btn.group(0)
    assert head.index('id="side-toggle"') < head.index('class="side-logo"')
    assert "<kbd>[</kbd>" in html(), "the [ shortcut is listed in Keyboard shortcuts"


def test_every_menu_item_has_an_icon_and_a_name_tooltip():
    # a shrunk menu shows only the icons, so each needs one, and a title naming it
    side = inside(html(), '<aside id="side"', "</aside>")
    buttons = re.findall(r"<button[^>]*(?:data-view|side-link)[^>]*>.*?</button>", side, re.S)
    assert len(buttons) == 19, len(buttons)   # 8 market pages, 8 news sections, Source status, shortcuts, Log out
    for b in buttons:
        assert "<svg" in b and 'class="nav-ic"' in b, b[:80]
        assert re.search(r'title="[^"]+"', b), b[:80]


def test_back_arrow_in_the_page_header():
    head = inside(html(), '<header class="page-head">', "</header>")
    btn = re.search(r'<button id="page-back"[^>]*>', head)
    assert btn and 'aria-label="Back to the previous page"' in btn.group(0) and "hidden" in btn.group(0)
    assert head.index('id="page-title"') < head.index('id="page-back"')   # at the right end of the header


def test_logo_goes_to_today():
    logo = re.search(r'<a [^>]*class="side-logo"[^>]*>', html())
    assert logo and 'href="#today"' in logo.group(0) and 'data-view="today"' not in logo.group(0)


def test_status_and_keys_close_on_a_click_outside():
    app = (ROOT / "web" / "app.js").read_text(encoding="utf-8")
    assert "function closeOnBackdrop(" in (ROOT / "web" / "status.js").read_text(encoding="utf-8")
    for id_ in ("status-dialog", "keys-dialog"):
        assert f'closeOnBackdrop($("#{id_}"))' in app, id_


def test_source_status_is_a_summary_not_a_25_row_table():
    dlg = inside(html(), '<dialog id="status-dialog">', "</dialog>")
    for id_ in ("status-summary", "status-problems", "status-groups"):
        assert f'id="{id_}"' in dlg, id_
    assert "<table" not in dlg   # one row per source made it about 950px tall (2,000px on a phone)


def test_day_filter_sits_next_to_the_source_filter():
    bar = inside(html(), '<div class="toolbar">', "</div>")
    assert bar.index('id="source"') < bar.index('id="day"') < bar.index('id="hide-read"')
    day = inside(bar, '<select id="day"', "</select>")
    assert re.findall(r'<option value="([^"]*)"', day) == ["", "today", "yesterday"]
    app = (ROOT / "web" / "app.js").read_text(encoding="utf-8")
    assert "state.day" in app and '$("#day").addEventListener("change"' in app


def test_feed_health_and_source_status_live_in_status_js():
    status = (ROOT / "web" / "status.js").read_text(encoding="utf-8")
    app = (ROOT / "web" / "app.js").read_text(encoding="utf-8")
    for fn in ("function feedProblem(", "async function checkHealth(", "function closeOnBackdrop(", "async function showStatus("):
        assert fn in status and fn not in app, fn
    order = re.findall(r'<script src="/static/([\w-]+)\.js', html())
    assert order.index("status") == order.index("app") - 1   # its functions are there before app.js wires them up
    assert len(app.splitlines()) < 450   # room under the 500-line limit again


def test_story_list_and_refresh_live_in_news_js():
    news = (ROOT / "web" / "news.js").read_text(encoding="utf-8")
    app = (ROOT / "web" / "app.js").read_text(encoding="utf-8")
    for fn in ("function card(", "function render(", "async function load(", "async function refresh(",
               "function autoRefreshIfDue("):
        assert fn in news and fn not in app, fn
    order = re.findall(r'<script src="/static/([\w-]+)\.js', html())
    assert order.index("reader") < order.index("news") < order.index("status")   # before app.js's init() runs
    assert len(app.splitlines()) < 450 and len(news.splitlines()) < 450   # under the 500-line limit


def test_listen_is_wired():
    order = re.findall(r'<script src="/static/([\w-]+)\.js', html())
    assert order.index("news") < order.index("listen") < order.index("app")   # after card(), before init()
    assert 'id="reader-listen"' in inside(html(), '<dialog id="reader"', "</dialog>")
    assert "<kbd>l</kbd>" in inside(html(), 'id="keys-dialog"', "</dialog>")
    assert re.search(r"\bl: \(\) =>", (ROOT / "web" / "keys.js").read_text(encoding="utf-8"))
    news = (ROOT / "web" / "news.js").read_text(encoding="utf-8")
    assert "listenButton(a)" in news
