"""Vercel's way in: it looks for `app` here (vercel.json; docs/DEVELOPER-GUIDE.md §1). On a PC, use `python -m news`."""
import os
import time

os.environ["TZ"] = "Asia/Bangkok"   # "today" on the page; Vercel itself always runs on UTC
if hasattr(time, "tzset"):
    time.tzset()
os.environ.setdefault("NEWS_PUBLIC_HOST", "*.vercel.app")   # everyone signs in (news/config.py)

from news.hosted import create_hosted_app  # noqa: E402  (after the settings it reads)

app = create_hosted_app()
