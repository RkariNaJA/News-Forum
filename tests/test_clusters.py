from datetime import datetime, timedelta, timezone

from news.clusters import groups, words

NOW = datetime(2026, 12, 15, 12, 0, tzinfo=timezone.utc)


def row(id_, source, title, hours_ago=1):
    return {"id": id_, "source": source, "title": title,
            "published": (NOW - timedelta(hours=hours_ago)).isoformat()}


def test_words_drop_small_words_and_plurals():
    assert words("BP agrees $3.6bn deal to exit the North Sea after 60 years") == \
        {"agree", "3.6bn", "deal", "exit", "north", "sea", "year"}
    assert words("Somalia’s national airline") == words("Somalia's national airline") == {"somalia", "national", "airline"}


def test_two_outlets_with_the_same_story_are_grouped():
    rows = [row(1, "The Guardian", "BP announces $3.6bn deal to exit North Sea after more than 60 years"),
            row(2, "BBC Business", "BP agrees $3.6bn deal to exit North Sea after 60 years"),
            row(3, "CNBC", "Meta outage disrupts Instagram, Facebook and WhatsApp")]
    g = groups(rows)
    assert g[1] == g[2] == [2, 1]   # same time: the newer id first, as the list sorts
    assert 3 not in g


def test_a_chain_of_reports_becomes_one_group_newest_first():
    rows = [row(1, "NPR", "Earthquake in China kills at least 61 as rescuers search in freezing temperatures", 3),
            row(2, "BBC Asia", "China earthquake kills at least 39 as rescuers race to find survivors in sub-zero temperatures", 9),
            row(3, "CNA", "Earthquake kills at least 62, injures 129 in China's freezing northwest", 1)]
    assert groups(rows)[2] == [3, 1, 2]


def test_one_outlet_alone_is_not_a_group():
    rows = [row(1, "The Guardian", "UK accuses Russia of cyberattack on energy sector"),
            row(2, "The Guardian", "UK accuses Russia of cyberattack on the energy sector")]
    assert groups(rows) == {}


def test_loosely_related_headlines_stay_apart():
    rows = [row(1, "Al Jazeera", "Xi, Trump split on tariffs ahead of trade talks at G20 summit"),
            row(2, "NPR", "The era of globalism is over, says the Trump administration ahead of G20 summit")]
    assert groups(rows) == {}


def test_reports_days_apart_are_not_the_same_story():
    rows = [row(1, "NPR", "UK accuses Russia of cyberattack on energy sector", 1),
            row(2, "DW", "UK accuses Russia of cyberattack on energy sector", 60)]
    assert groups(rows) == {}
