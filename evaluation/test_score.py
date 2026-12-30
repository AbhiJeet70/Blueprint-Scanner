import json
from pathlib import Path

import pytest
from score import (
    RESULTS,
    Score,
    before_agent,
    compare,
    correct,
    load_key,
    margin,
    pair,
    percent_right,
    report,
    score,
    tidy,
)

TRUTH = [("1", "A-1", "2"), ("2", "B-20", "1"), ("3", "C-3", "4")]
ROLES = ["item", "part_number", "description", "quantity"]


def reading(rows, decisions=(), roles=ROLES):
    columns = [{"name": role, "role": role} for role in roles]
    table = {"columns": columns, "rows": [{"id": i, "cells": cells} for i, cells in enumerate(rows, 1)]}
    return {"tables": [table], "decisions": list(decisions)}


def change(row, column, old, new):
    return {"kind": "changed", "rowId": row, "column": column, "from": old, "to": new, "reason": ""}


def counts(right, rows=10):
    return Score(rows, right, right, (right, right, right), 0, 0, 0, 0)


RIGHT = [["1", "A-1", "PIN", "2"], ["2", "B-20", "NUT", "1"], ["3", "C-3", "CAP", "4"]]


def test_spaces_capitals_stars_and_a_closing_stop_are_ignored():
    assert tidy("* 7") == "7"
    assert tidy("ms35692-69.") == tidy("MS 35692-69")
    assert tidy("B-1") != tidy("8-1")
    assert tidy("KLM3/10") != tidy("KLM310")


def test_a_perfect_reading():
    result = score(reading(RIGHT), TRUTH)
    assert (result.right, result.fields, result.missing, result.extra) == (3, (3, 3, 3), 0, 0)


def test_one_wrong_character_makes_the_row_wrong():
    rows = [RIGHT[0], ["2", "8-20", "NUT", "1"], RIGHT[2]]
    result = score(reading(rows), TRUTH)
    assert (result.right, result.fields) == (2, (3, 2, 3))


def test_a_missed_or_extra_row_does_not_shift_the_rows_after_it():
    assert pair(TRUTH, [TRUTH[0], TRUTH[2]]) == [0, None, 1]
    assert pair(TRUTH, [TRUTH[0], ("", "NOISE", ""), TRUTH[1], TRUTH[2]]) == [0, 2, 3]
    result = score(reading([RIGHT[0], RIGHT[2]]), TRUTH)
    assert (result.right, result.missing, result.extra) == (2, 1, 0)


def test_headings_and_tables_without_part_numbers_are_not_parts():
    assert score(reading([["", "", "GROUP 0601", ""], *RIGHT]), TRUTH).extra == 0
    assert score(reading(RIGHT, roles=["other"] * 4), TRUTH).missing == 3


def test_a_short_row_is_scored_and_does_not_crash():
    assert score(reading([["1", "A-1"], *RIGHT[1:]]), TRUTH).fields == (3, 3, 2)


def test_changes_are_undone_newest_first():
    result = reading([["1", "C", "", ""]], [change(1, 1, "A", "B"), change(1, 1, "B", "C")])
    assert before_agent(result)[0]["rows"][0]["cells"][1] == "A"
    assert result["tables"][0]["rows"][0]["cells"][1] == "C"


def test_counts_what_the_agent_fixed_and_broke():
    rows = [["1", "A-1", "PIN", "9"], RIGHT[1], RIGHT[2]]
    result = score(reading(rows, [change(1, 3, "2", "9"), change(2, 1, "B-2O", "B-20")]), TRUTH)
    assert (result.right_before, result.right, result.fixed, result.broken) == (2, 2, 1, 1)


def test_corrections_change_drop_and_complete_rows_without_touching_the_original():
    key = {"a.png": [("1", "OLD", ""), ("", "HALF", ""), ("2", "KEEP", "")]}
    fixes = [
        {"image": "a.png", "item": "1", "key": "OLD", "page": "NEW", "quantity": "3"},
        {"image": "a.png", "item": "", "key": "HALF", "page": None},
        {"image": "a.png", "item": "2", "key": "KEEP", "quantity": "5"},
    ]
    assert correct(key, fixes) == {"a.png": [("1", "NEW", "3"), ("2", "KEEP", "5")]}
    assert key["a.png"][0] == ("1", "OLD", "")
    with pytest.raises(ValueError, match="No row"):
        correct(key, [{"image": "a.png", "item": "9", "key": "X", "page": "Y"}])


def test_the_published_corrections_fit_the_answer_key():
    key = load_key(RESULTS / "answer-key.csv")
    fixes = json.loads((RESULTS / "key-fixes.json").read_text(encoding="utf-8"))
    assert (len(key), sum(map(len, key.values()))) == (58, 944)
    assert sum(map(len, correct(key, fixes).values())) == 943


def test_the_margin_holds_the_score_and_repeats():
    tables = [counts(right) for right in [10, 9, 10, 7, 10, 10, 8, 10, 10, 9, 10, 10]]
    low, high = margin(tables, percent_right)
    assert low < percent_right(tables) < high <= 100
    assert margin(tables, percent_right) == (low, high)


def test_no_margin_when_it_would_mislead():
    assert margin([counts(9), counts(10)], percent_right) is None
    assert margin([counts(10)] * 30, percent_right) is None


def test_the_lead_compares_each_table_with_itself():
    once = [counts(n) for n in [2, 9, 5, 7, 3, 8, 6, 4, 9, 1]]
    # Always exactly one more row right, so there is nothing uncertain about the lead.
    assert compare(once, [counts(t.right + 1) for t in once]) == (
        "Agent minus one simple call: +10.0 points (no margin yet)"
    )


def test_an_unfinished_test_says_so(tmp_path: Path):
    key = {"a.png": TRUTH, "b.png": TRUTH}
    for way in ("agent", "once"):
        (tmp_path / way).mkdir()
        saved = {"image": "a.png", "result": reading(RIGHT)}
        (tmp_path / way / "a.json").write_text(json.dumps(saved), encoding="utf-8")
    (tmp_path / "failed.jsonl").write_text('{"image": "a.png", "way": "once", "message": "busy"}\n', encoding="utf-8")
    text = report(tmp_path, key, [], set(key))
    assert "1 of 2 tables" in text
    assert "NOT FINAL" in text
    assert "3 of 3 rows right" in text
    assert "one simple call 1, agent 0" in text
    assert "NOT FINAL" not in report(tmp_path, {"a.png": TRUTH}, [], {"a.png"})
