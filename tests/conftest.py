import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

FIXTURES = Path(__file__).resolve().parent / "fixtures"


# Tests marked "live" need internet (the price-row tests also a browser), so a plain run skips them.
def pytest_addoption(parser):
    parser.addoption("--live", action="store_true", help="also run tests that need internet (and, for some, a browser)")


def pytest_configure(config):
    config.addinivalue_line("markers", "live: needs internet (some also a browser); run with --live")


def pytest_collection_modifyitems(config, items):
    if config.getoption("--live"):
        return
    skip = pytest.mark.skip(reason="needs internet: run with --live")
    for item in items:
        if "live" in item.keywords:
            item.add_marker(skip)


# The sign-in for the public address reads SITE_USERNAME and SITE_PASSWORD the same way
@pytest.fixture(autouse=True)
def no_site_login(monkeypatch, tmp_path):
    from news import sitelogin
    monkeypatch.delenv(sitelogin.USER_ENV, raising=False)
    monkeypatch.delenv(sitelogin.PASSWORD_ENV, raising=False)
    monkeypatch.setattr(sitelogin, "ENV_PATH", tmp_path / "no.env")


# The lock on My holdings reads HOLDINGS_PASSWORD from the real .env: no test may see it, or lock on it
@pytest.fixture(autouse=True)
def no_holdings_password(monkeypatch, tmp_path):
    from news import holdlock
    monkeypatch.delenv(holdlock.PASSWORD_ENV, raising=False)
    monkeypatch.setattr(holdlock, "ENV_PATH", tmp_path / "no.env")
