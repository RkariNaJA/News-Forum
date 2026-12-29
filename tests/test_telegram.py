import json
from datetime import datetime

import httpx
import pytest

from news import telegram
from news.telegram import format_message, get_quotes, read_settings

NOW = datetime(2026, 11, 24, 10, 30)


@pytest.fixture(autouse=True)
def no_env_vars(monkeypatch):
    monkeypatch.delenv(telegram.TOKEN_ENV, raising=False)
    monkeypatch.delenv(telegram.CHAT_ENV, raising=False)


# ---- settings -------------------------------------------------------------------------------------
@pytest.mark.parametrize("text", [
    "",
    "TELEGRAM_BOT_TOKEN=123:abc\nTELEGRAM_CHAT_ID=\n",
    "TELEGRAM_BOT_TOKEN=\nTELEGRAM_CHAT_ID=555\n",
    "TELEGRAM_BOT_TOKEN=   \nTELEGRAM_CHAT_ID=  \n",
])
def test_settings_need_both_values(tmp_path, text):
    env = tmp_path / ".env"
    env.write_text(text, encoding="utf-8")
    assert read_settings(env) is None


def test_settings_from_env_file_and_environment(tmp_path, monkeypatch):
    env = tmp_path / ".env"
    env.write_text("SOSOVALUE_API_KEY=x\nTELEGRAM_BOT_TOKEN=123:abc\nTELEGRAM_CHAT_ID=555\n", encoding="utf-8")
    assert read_settings(env) == ("123:abc", "555")
    monkeypatch.setenv(telegram.CHAT_ENV, "777")      # the environment wins over .env
    assert read_settings(env) == ("123:abc", "777")
    assert read_settings(tmp_path / "missing.env") is None   # no token anywhere; a missing file never raises


# ---- prices ---------------------------------------------------------------------------------------
BINANCE = {
    "BTCUSDT": {"lastPrice": "60453.40", "priceChange": "-853.79", "priceChangePercent": "-1.393"},
    "ETHUSDT": {"lastPrice": "3012.10", "priceChange": "-40.22", "priceChangePercent": "-1.318"},
    "ADAUSDT": {"lastPrice": "0.14890000", "priceChange": "0.00300000", "priceChangePercent": "2.056"},
    "OPUSDT": {"lastPrice": "0.07170000", "priceChange": "0.00010000", "priceChangePercent": "0.140"},
    "PAXGUSDT": {"lastPrice": "3623.25", "priceChange": "27.11", "priceChangePercent": "0.754"},
}
YAHOO_OK = {"chart": {"result": [{"meta": {"regularMarketPrice": 3629.3, "chartPreviousClose": 3651.4}}]}}
NVDA_OK = {"chart": {"result": [{"meta": {"regularMarketPrice": 129.86, "chartPreviousClose": 130.87}}]}}


def _client(yahoo=lambda req: httpx.Response(200, json=YAHOO_OK), binance_down=(),
            nvda=lambda req: httpx.Response(200, json=NVDA_OK)):
    def handler(req):
        if req.url.host == "query1.finance.yahoo.com":
            if req.url.path.endswith("/NVDA"):
                return nvda(req)
            assert "GC=F" in req.url.path
            return yahoo(req)
        symbol = req.url.params["symbol"]
        if symbol in binance_down:
            raise httpx.ConnectError("[SSL: UNEXPECTED_EOF_WHILE_READING] EOF")
        return httpx.Response(200, json=BINANCE[symbol])
    return httpx.Client(transport=httpx.MockTransport(handler))


def test_quotes_from_binance_and_yahoo():
    with _client() as c:
        quotes = get_quotes(c)
    assert [q["name"] for q in quotes] == ["BTC", "ETH", "ADA", "OP", "NVDA", "GOLD"]
    btc, eth, ada, op, nvda, gold = quotes
    assert btc == {"name": "BTC", "price": 60453.40, "change": -853.79, "pct": -1.393, "note": None}
    assert eth["price"] == 3012.10
    assert ada == {"name": "ADA", "price": 0.1489, "change": 0.003, "pct": 2.056, "note": None}
    assert op == {"name": "OP", "price": 0.0717, "change": 0.0001, "pct": 0.14, "note": None}
    assert nvda["name"] == "NVDA" and nvda["price"] == 129.86 and nvda["note"] is None
    assert nvda["change"] == pytest.approx(-1.01)
    assert nvda["pct"] == pytest.approx(-1.01 / 130.87 * 100)
    assert gold["name"] == "GOLD" and gold["price"] == 3629.3 and gold["note"] is None
    assert gold["change"] == pytest.approx(-22.1)
    assert gold["pct"] == pytest.approx(-22.1 / 3651.4 * 100)


@pytest.mark.parametrize("yahoo", [
    lambda req: httpx.Response(500),
    lambda req: httpx.Response(200, json={"chart": {"result": [{"meta": {"regularMarketPrice": None,
                                                                         "chartPreviousClose": 3651.4}}]}}),
    lambda req: httpx.Response(200, json={"chart": {"result": None, "error": {"code": "Not Found"}}}),
    lambda req: httpx.Response(200, text="<html>not json</html>"),
])
def test_gold_falls_back_to_paxg(yahoo):
    with _client(yahoo=yahoo) as c:
        gold = get_quotes(c)[-1]
    why = gold.pop("why")
    assert gold == {"name": "GOLD", "price": 3623.25, "change": 27.11, "pct": 0.754, "note": "PAXG"}
    assert why   # the reason Yahoo failed, for the log


def _yahoo_meta(price, prev):
    # json.dumps writes NaN / Infinity as a real server might (httpx's json= refuses them)
    body = json.dumps({"chart": {"result": [{"meta": {"regularMarketPrice": price, "chartPreviousClose": prev}}]}})
    return lambda req: httpx.Response(200, content=body.encode(), headers={"content-type": "application/json"})


@pytest.mark.parametrize("price, prev", [
    (3629.3, 0), (float("nan"), 3651.4), (3629.3, float("inf")), (-1.0, 3651.4), (0, 3651.4),
])
def test_bad_yahoo_numbers_fall_back_to_paxg(price, prev):
    with _client(yahoo=_yahoo_meta(price, prev)) as c:
        gold = get_quotes(c)[-1]
    assert gold["note"] == "PAXG" and gold["price"] == 3623.25


@pytest.mark.parametrize("field, value", [("lastPrice", "nan"), ("lastPrice", "0"), ("priceChange", "inf")])
def test_bad_binance_numbers_make_that_price_unavailable(monkeypatch, field, value):
    monkeypatch.setitem(BINANCE, "BTCUSDT", {**BINANCE["BTCUSDT"], field: value})
    with _client() as c:
        btc, eth = get_quotes(c)[:2]
    assert btc["name"] == "BTC" and btc["error"] and eth["price"] == 3012.10


def test_one_failed_price_keeps_the_others():
    with _client(binance_down=("ETHUSDT",)) as c:
        btc, eth, ada, op, nvda, gold = get_quotes(c)
    assert btc["price"] == 60453.40 and ada["price"] == 0.1489 and gold["price"] == 3629.3
    assert eth["name"] == "ETH" and eth["error"] and "price" not in eth


@pytest.mark.parametrize("nvda", [
    lambda req: httpx.Response(500),
    lambda req: httpx.Response(200, json={"chart": {"result": None, "error": {"code": "Not Found"}}}),
    _yahoo_meta(float("nan"), 130.87),
])
def test_nvda_unavailable_keeps_gold_from_yahoo(nvda):
    with _client(nvda=nvda) as c:
        quotes = get_quotes(c)
    nvda_q, gold = quotes[-2:]
    assert nvda_q["name"] == "NVDA" and nvda_q["error"] and "price" not in nvda_q
    assert gold["price"] == 3629.3 and gold["note"] is None


def test_gold_unavailable_when_both_sources_fail():
    with _client(yahoo=lambda req: httpx.Response(503), binance_down=("PAXGUSDT",)) as c:
        gold = get_quotes(c)[-1]
    assert gold["name"] == "GOLD" and gold["error"]


# ---- message --------------------------------------------------------------------------------------
QUOTES = [
    {"name": "BTC", "price": 60453.40, "change": -853.79, "pct": -1.393, "note": None},
    {"name": "ETH", "price": 3012.10, "change": -40.22, "pct": -1.318, "note": None},
    {"name": "ADA", "price": 0.1489, "change": 0.003, "pct": 2.056, "note": None},
    {"name": "OP", "price": 0.0717, "change": 0.0001, "pct": 0.14, "note": None},
    {"name": "NVDA", "price": 129.86, "change": -1.01, "pct": -0.7718, "note": None},
    {"name": "GOLD", "price": 3629.3, "change": -22.1, "pct": -0.6052, "note": None},
]


def test_message_format():
    assert format_message(QUOTES, NOW) == (
        "📊 Prices · Tue 24 Nov 10:30\n"
        "<pre>BTC   $60,453.40   -853.79  (-1.39%)\n"
        "ETH    $3,012.10    -40.22  (-1.32%)\n"
        "ADA      $0.1489   +0.0030  (+2.06%)\n"
        "OP       $0.0717   +0.0001  (+0.14%)\n"
        "NVDA     $129.86     -1.01  (-0.77%)\n"
        "GOLD   $3,629.30    -22.10  (-0.61%)</pre>\n"
        "Crypto: since 00:00 UTC (Binance) · NVDA: since previous close (Yahoo) · "
        "Gold: since previous close (Yahoo gold futures)")


@pytest.mark.parametrize("price, change, line", [
    (1.0, 0.02, "ADA        $1.00     +0.02  (+2.00%)"),        # $1 and up: 2 decimals
    (0.9999, -0.0004, "ADA      $0.9999   -0.0004  (+2.00%)"),  # under $1: 4 decimals
])
def test_prices_under_one_dollar_get_four_decimals(price, change, line):
    quote = {"name": "ADA", "price": price, "change": change, "pct": 2.0, "note": None}
    assert format_message([quote], NOW).splitlines()[1] == "<pre>" + line + "</pre>"


def test_message_marks_rises_unavailable_and_paxg():
    quotes = [{"name": "BTC", "price": 101234.5, "change": 1500.0, "pct": 1.5, "note": None},
              {"name": "ETH", "error": "Timed out"},
              {"name": "GOLD", "price": 3623.25, "change": 27.11, "pct": 0.754, "note": "PAXG"}]
    lines = format_message(quotes, NOW).splitlines()
    assert lines[1] == "<pre>BTC  $101,234.50 +1,500.00  (+1.50%)"
    assert lines[2] == "ETH    unavailable"
    assert lines[3] == "GOLD   $3,623.25    +27.11  (+0.75%)</pre>"
    assert lines[4] == ("Crypto: since 00:00 UTC (Binance) · NVDA: since previous close (Yahoo) · "
                        "Gold: since 00:00 UTC (Binance PAXG)")


# ---- sending --------------------------------------------------------------------------------------
TOKEN = "123456:SECRET-token"


def _tg_client(reply, prices=None):
    seen = []
    def handler(req):
        seen.append(req)
        if req.url.host == "api.telegram.org":
            return reply(req)
        return (prices or _price_reply)(req)
    return httpx.Client(transport=httpx.MockTransport(handler)), seen


def _price_reply(req):
    if req.url.host == "query1.finance.yahoo.com":
        return httpx.Response(200, json=NVDA_OK if req.url.path.endswith("/NVDA") else YAHOO_OK)
    return httpx.Response(200, json=BINANCE[req.url.params["symbol"]])


def test_send_posts_html_message_to_the_chat():
    client, seen = _tg_client(lambda req: httpx.Response(200, json={"ok": True, "result": {}}))
    with client:
        telegram.send(TOKEN, "555", "<pre>hi</pre>", client)
    req = seen[0]
    assert req.method == "POST" and req.url.path == f"/bot{TOKEN}/sendMessage"
    assert json.loads(req.content) == {"chat_id": "555", "text": "<pre>hi</pre>", "parse_mode": "HTML"}


def test_send_error_hides_token():
    def down(req):
        raise httpx.ConnectError(f"connection failed for {req.url}")
    client, _ = _tg_client(down)
    with client, pytest.raises(telegram.TelegramError) as info:
        telegram.send(TOKEN, "555", "x", client)
    assert TOKEN not in str(info.value) and "SECRET" not in str(info.value)
    assert "Couldn't connect" in str(info.value)


def test_telegram_refusal_is_readable():
    client, _ = _tg_client(lambda req: httpx.Response(
        400, json={"ok": False, "error_code": 400, "description": "Bad Request: chat not found"}))
    with client, pytest.raises(telegram.TelegramError, match="Telegram refused the message: Bad Request: chat not found"):
        telegram.send(TOKEN, "555", "x", client)


def test_send_prices_not_set_up(tmp_path):
    client, seen = _tg_client(lambda req: httpx.Response(200, json={"ok": True}))
    with client:
        status = telegram.send_prices(tmp_path / ".env", client, NOW)
    assert status == "Not set up: add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID to .env"
    assert seen == []


def test_send_prices_sends_the_formatted_message(tmp_path):
    env = tmp_path / ".env"
    env.write_text(f"TELEGRAM_BOT_TOKEN={TOKEN}\nTELEGRAM_CHAT_ID=555\n", encoding="utf-8")
    client, seen = _tg_client(lambda req: httpx.Response(200, json={"ok": True}))
    with client:
        assert telegram.send_prices(env, client, NOW) == "Sent"
    sent = json.loads([r for r in seen if r.url.host == "api.telegram.org"][0].content)
    assert sent["text"].startswith("📊 Prices · Tue 24 Nov 10:30\n<pre>BTC   $60,453.40")


def test_send_waits_long_enough_to_see_a_rate_limit():
    # Telegram can hold a request ~33 s before answering 429; a shorter wait reports only "Timed out"
    client, seen = _tg_client(lambda req: httpx.Response(200, json={"ok": True}))
    with client:
        telegram.send(TOKEN, "555", "x", client)
    assert seen[0].extensions["timeout"]["read"] == telegram.SEND_TIMEOUT == 40.0


def test_rate_limit_is_named():
    client, _ = _tg_client(lambda req: httpx.Response(429, json={
        "ok": False, "error_code": 429, "description": "Too Many Requests: retry after 32",
        "parameters": {"retry_after": 32}}))
    with client, pytest.raises(telegram.TelegramError,
                               match="Telegram refused the message: Too Many Requests: retry after 32"):
        telegram.send(TOKEN, "555", "x", client)


def test_status_says_what_was_missing(tmp_path):
    env = tmp_path / ".env"
    env.write_text(f"TELEGRAM_BOT_TOKEN={TOKEN}\nTELEGRAM_CHAT_ID=555\n", encoding="utf-8")
    def prices(req):
        if req.url.host == "query1.finance.yahoo.com":
            return httpx.Response(503)
        symbol = req.url.params["symbol"]
        if symbol == "ETHUSDT":
            raise httpx.ConnectError("[SSL: UNEXPECTED_EOF_WHILE_READING] EOF")
        if symbol == "OPUSDT":
            return httpx.Response(404)
        return httpx.Response(200, json=BINANCE[symbol])
    client, _ = _tg_client(lambda req: httpx.Response(200, json={"ok": True}), prices=prices)
    with client:
        status = telegram.send_prices(env, client, NOW)
    assert status == ("Sent (ETH unavailable: Couldn't connect (network or firewall); "
                      "OP unavailable: Not found (404); "
                      "NVDA unavailable: The site is having problems (503); "
                      "gold from PAXG, Yahoo failed: The site is having problems (503))")


def test_send_prices_failure_is_a_status_without_the_token(tmp_path):
    env = tmp_path / ".env"
    env.write_text(f"TELEGRAM_BOT_TOKEN={TOKEN}\nTELEGRAM_CHAT_ID=555\n", encoding="utf-8")
    def down(req):
        raise httpx.ConnectError(f"connection failed for {req.url}")
    client, _ = _tg_client(down)
    with client:
        status = telegram.send_prices(env, client, NOW)
    assert status.startswith("Failed:") and "SECRET" not in status


@pytest.mark.parametrize("token", [
    "123:ab\x00c",        # httpx raises InvalidURL (not an HTTPError): used to escape as a crash
    "123:a/../../x",      # would quietly post to a different Telegram address
    "123:a?x=1", "123:a#f", "123:abc def", "123:abé", "no-colon", ":abc", "123:",
])
def test_malformed_token_is_refused_before_sending(token):
    client, seen = _tg_client(lambda req: httpx.Response(200, json={"ok": True}))
    with client, pytest.raises(telegram.TelegramError) as info:
        telegram.send(token, "555", "x", client)
    assert seen == []
    assert str(info.value) == telegram.BAD_TOKEN and token not in str(info.value)


def test_malformed_token_is_a_plain_failure_status(tmp_path, monkeypatch):
    monkeypatch.setenv(telegram.TOKEN_ENV, "123:ab\x7fc")
    monkeypatch.setenv(telegram.CHAT_ENV, "555")
    client, seen = _tg_client(lambda req: httpx.Response(200, json={"ok": True}))
    with client:
        status = telegram.send_prices(tmp_path / ".env", client, NOW)
    assert status == f"Failed: {telegram.BAD_TOKEN}"
    assert [r for r in seen if r.url.host == "api.telegram.org"] == []


# ---- schedule -------------------------------------------------------------------------------------
def test_slots_are_the_agreed_times():
    assert telegram.SLOTS == ("08:30", "10:30", "12:30", "14:30", "16:30", "17:30")


@pytest.mark.parametrize("hm, due", [
    ((8, 30), "2026-11-24 08:30"), ((8, 35), "2026-11-24 08:30"), ((8, 39), "2026-11-24 08:30"),
    ((8, 40), None), ((8, 41), None), ((8, 29), None), ((17, 30), "2026-11-24 17:30"),
    ((18, 0), None), ((18, 30), None), ((0, 0), None),
])
def test_due_slot_window(hm, due):
    assert telegram.due_slot(datetime(2026, 11, 24, *hm, 15), set()) == due


def test_due_slot_never_repeats_a_sent_slot():
    assert telegram.due_slot(datetime(2026, 11, 24, 8, 31), {"2026-11-24 08:30"}) is None
    assert telegram.due_slot(datetime(2026, 11, 25, 8, 31), {"2026-11-24 08:30"}) == "2026-11-25 08:30"


def test_notifier_sends_each_slot_once_and_survives_errors(capsys):
    calls = []
    def flaky_send():
        calls.append(1)
        if len(calls) == 1:
            raise RuntimeError("boom")
        return "Sent"
    clock = iter([datetime(2026, 11, 24, 8, 30), datetime(2026, 11, 24, 8, 31),   # 08:30 fails once
                  datetime(2026, 11, 24, 9, 0),                                    # nothing due
                  datetime(2026, 11, 24, 10, 30), datetime(2026, 11, 24, 10, 32)])  # 10:30 sent once
    n = telegram.PriceNotifier(send=flaky_send, clock=lambda: next(clock))
    for _ in range(5):
        n.tick()
    assert len(calls) == 2
    out = capsys.readouterr().out
    assert "08:30" in out and "RuntimeError" in out and "10:30: Sent" in out


def _clock_at(*hms):
    times = iter([datetime(2026, 11, 24, h, m, s) for h, m, s in hms])
    return lambda: next(times)


def test_failed_send_is_tried_again_after_two_minutes(tmp_path, capsys):
    # 24 Nov 12:30 was lost to one Telegram time-out: the slot is now tried again while it's still open
    state, results = tmp_path / "telegram-sent.txt", iter(["Failed: Couldn't reach Telegram: Timed out", "Sent"])
    calls = []
    n = telegram.PriceNotifier(send=lambda: calls.append(1) or next(results), state_path=state,
                               clock=_clock_at((12, 30, 5), (12, 30, 35), (12, 31, 5), (12, 32, 5), (12, 32, 35)))
    for _ in range(5):
        n.tick()
    assert len(calls) == 2   # 12:30:05 failed, 12:30:35 and 12:31:05 wait, 12:32:05 sent, 12:32:35 done
    assert state.read_text(encoding="utf-8").strip() == "2026-11-24 12:30"
    out = capsys.readouterr().out
    assert "Timed out (try 1 of 3; trying again at 12:32)" in out and "12:30: Sent (after 2 tries)" in out


def test_failing_slot_gives_up_after_three_tries(capsys):
    calls = []
    n = telegram.PriceNotifier(send=lambda: calls.append(1) or "Failed: Telegram refused the message: HTTP 502",
                               clock=_clock_at((8, 30, 0), (8, 32, 0), (8, 34, 0), (8, 36, 0)))
    for _ in range(4):
        n.tick()
    assert len(calls) == 3
    assert "08:30: Failed: Telegram refused the message: HTTP 502 (after 3 tries)" in capsys.readouterr().out


def test_no_retry_once_the_slot_closes():
    # a try at 08:38 would retry at 08:40, when the 10-minute window has closed: it's the last one
    calls = []
    n = telegram.PriceNotifier(send=lambda: calls.append(1) or "Failed: Couldn't reach Telegram: Timed out",
                               clock=_clock_at((8, 38, 0), (8, 39, 50)))
    n.tick(); n.tick()
    assert len(calls) == 1


def test_crash_in_send_is_retried_too():
    results = iter([RuntimeError("boom"), "Sent"])
    def send():
        r = next(results)
        if isinstance(r, Exception):
            raise r
        return r
    n = telegram.PriceNotifier(send=send, clock=_clock_at((10, 30, 0), (10, 32, 0)))
    n.tick(); n.tick()
    assert "2026-11-24 10:30" in n._sent


def test_malformed_token_is_not_retried():
    calls = []
    n = telegram.PriceNotifier(send=lambda: calls.append(1) or f"Failed: {telegram.BAD_TOKEN}",
                               clock=_clock_at((8, 30, 0), (8, 32, 0), (8, 34, 0)))
    for _ in range(3):
        n.tick()
    assert len(calls) == 1


def test_restart_after_a_failed_try_still_retries(tmp_path):
    state = tmp_path / "telegram-sent.txt"
    telegram.PriceNotifier(send=lambda: "Failed: Couldn't reach Telegram: Timed out", clock=_at(14, 31),
                           state_path=state).tick()
    calls = []
    telegram.PriceNotifier(send=lambda: calls.append(1) or "Sent", clock=_at(14, 33), state_path=state).tick()
    assert calls == [1]


def test_notifier_says_not_set_up_only_once(capsys):
    clock = iter([datetime(2026, 11, 24, 8, 30), datetime(2026, 11, 24, 10, 30)])
    n = telegram.PriceNotifier(send=lambda: "Not set up: add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID to .env",
                               clock=lambda: next(clock))
    n.tick(); n.tick()
    assert capsys.readouterr().out.count("Not set up") == 1


def _at(h, m):
    return lambda: datetime(2026, 11, 24, h, m)


def test_restart_inside_a_slot_window_does_not_send_again(tmp_path):
    state, calls = tmp_path / "telegram-sent.txt", []
    telegram.PriceNotifier(send=lambda: calls.append("first") or "Sent", clock=_at(14, 31), state_path=state).tick()
    telegram.PriceNotifier(send=lambda: calls.append("restart") or "Sent", clock=_at(14, 35), state_path=state).tick()
    assert calls == ["first"]
    assert state.read_text(encoding="utf-8").strip() == "2026-11-24 14:30"


def test_restart_still_sends_the_next_slot(tmp_path):
    state, calls = tmp_path / "telegram-sent.txt", []
    state.write_text("2026-11-24 14:30\n", encoding="utf-8")
    telegram.PriceNotifier(send=lambda: calls.append(1) or "Sent", clock=_at(16, 31), state_path=state).tick()
    assert calls == [1] and state.read_text(encoding="utf-8").strip() == "2026-11-24 16:30"


@pytest.mark.parametrize("junk", ["", "garbage\n", "2026-11-24 14:30; rm -rf\n", "\x00\xff"])
def test_unreadable_record_is_ignored(tmp_path, junk):
    state, calls = tmp_path / "telegram-sent.txt", []
    state.write_text(junk, encoding="latin-1")
    telegram.PriceNotifier(send=lambda: calls.append(1) or "Sent", clock=_at(14, 31), state_path=state).tick()
    assert calls == [1]


def test_record_that_cannot_be_read_or_written_never_blocks_a_send(tmp_path, capsys):
    calls = []   # the "file" is a folder: reading and writing both fail with OSError
    telegram.PriceNotifier(send=lambda: calls.append(1) or "Sent", clock=_at(14, 31), state_path=tmp_path).tick()
    assert calls == [1] and "14:30: Sent" in capsys.readouterr().out


class _StopLoop(BaseException):
    pass


def test_loop_keeps_running_after_an_error_outside_send(monkeypatch):
    # e.g. the log file failing to write: the timer must not die silently for the rest of the session
    naps = []
    def nap(seconds):
        naps.append(seconds)
        if len(naps) == 3:
            raise _StopLoop
    monkeypatch.setattr(telegram.time, "sleep", nap)
    calls = []
    def clock():
        calls.append(1)
        if len(calls) == 1:
            raise OSError("log file unavailable")
        return datetime(2026, 11, 24, 9, 0)
    n = telegram.PriceNotifier(send=lambda: "Sent", clock=clock, poll_seconds=30)
    with pytest.raises(_StopLoop):
        n._run()
    assert len(calls) == 3 and naps == [30, 30, 30]


def test_binance_change_is_since_the_start_of_the_utc_day():
    seen = []
    def handler(req):
        seen.append(req)
        if req.url.host == "query1.finance.yahoo.com":
            return httpx.Response(200, json=NVDA_OK if req.url.path.endswith("/NVDA") else YAHOO_OK)
        return httpx.Response(200, json=BINANCE[req.url.params["symbol"]])
    with httpx.Client(transport=httpx.MockTransport(handler)) as c:
        get_quotes(c)
    binance = [r for r in seen if r.url.host == "data-api.binance.vision"]
    assert binance and all(r.url.path == "/api/v3/ticker/tradingDay" and r.url.params["timeZone"] == "0"
                           for r in binance)
