"""Paths and settings for News Forum."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FEEDS_PATH = ROOT / "feeds.json"
DATA_DIR = Path(os.environ.get("NEWS_DATA_DIR") or ROOT / "data")   # a hosted copy keeps it on its own disk (Dockerfile)
DB_PATH = DATA_DIR / "news.db"
TELEGRAM_SENT_PATH = DATA_DIR / "telegram-sent.txt"   # last price slot sent, so a restart doesn't resend
WEB_DIR = ROOT / "web"

# Set only on a hosted copy: the host names it is opened at, comma-separated (e.g. http--news-forum--abc123.code.run).
# It then listens on every address, and every visitor must sign in: there is no "this PC" (sitelogin.is_local).
PUBLIC_HOSTS = tuple(h.strip().lower() for h in os.environ.get("NEWS_PUBLIC_HOST", "").split(",") if h.strip())
HOST = "0.0.0.0" if PUBLIC_HOSTS else "127.0.0.1"
PORT = 8770
# Host names the server answers to (blocks DNS rebinding). *.ts.net is this PC's Tailscale name, used when
# `tailscale serve` or `funnel` passes on requests from outside (sitelogin.py asks those to sign in); only Tailscale can point those names anywhere.
ALLOWED_HOSTS = PUBLIC_HOSTS or ("127.0.0.1", "localhost", "*.ts.net")

STALE_MINUTES = 30   # a feed is re-fetched on page open when older than this
KEEP_DAYS = 2        # calendar days in this PC's time zone: 2 = today and yesterday. Older stories are
                     # skipped and trimmed (saved ones stay)
CATEGORIES = ("world", "business", "markets", "asia", "tech")  # markets = Crypto & Investing tab, tech = AI tab
