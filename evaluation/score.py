"""Score PartsScribe's readings against the answer key, with a margin of error.

    python evaluation/score.py              the 52 test tables
    python evaluation/score.py practice     the practice tables

Every table is read in two ways: "once" is one simple AI call on the whole page, and "agent" is
the app. A row is right only if its item number, part number and quantity all match the page.
Needs Python 3.10 or newer and nothing else.
"""

from __future__ import annotations

import csv
import json
import random
import re
import sys
from collections import Counter
from collections.abc import Callable, Sequence
from copy import deepcopy
from dataclasses import dataclass
from pathlib import Path
from typing import Any

RESULTS = Path(__file__).parent.parent / "results"
FIELDS = ("item", "part_number", "quantity")
# Tables seen while the agent was being built. They are never part of the test.
PRACTICE = {f"figure_{n}__table_1.png" for n in (4, 10, 17, 24, 36, 41)}
SAMPLES = 10_000

Values = tuple[str, str, str]
Json = dict[str, Any]


def tidy(value: str) -> str:
    """Ignore spaces, capitals, a closing full stop and the star that marks a changed row."""
    return re.sub(r"^\*+|\.+$", "", re.sub(r"\s+", "", value.upper()))


def matches(truth: Values, read: Values) -> tuple[bool, bool, bool]:
    item, part, quantity = (tidy(a) == tidy(b) for a, b in zip(truth, read, strict=True))
    return item, part, quantity


# ---------------------------------------------------------------- the answer key


def load_key(path: Path) -> dict[str, list[Values]]:
    key: dict[str, list[Values]] = {}
    with path.open(newline="", encoding="utf-8-sig") as file:
        for row in csv.DictReader(file):
            key.setdefault(row["filename"], []).append((row["item_no"], row["part_no"], row["quantity"]))
    return key


def correct(key: dict[str, list[Values]], fixes: Sequence[Json]) -> dict[str, list[Values]]:
    """Apply the corrections that were checked by eye. A page value of null is a row that is not printed."""
    key = {image: list(rows) for image, rows in key.items()}
    for fix in fixes:
        rows = key[fix["image"]]
        at = next((i for i, (item, part, _) in enumerate(rows) if (item, part) == (fix["item"], fix["key"])), None)
        if at is None:
            raise ValueError(f"No row in the answer key for {fix['image']}, item {fix['item']}")
        if fix.get("page", "") is None:
            del rows[at]
        else:
            item, part, quantity = rows[at]
            rows[at] = (item, fix.get("page", part), fix.get("quantity", quantity))
    return key


# ---------------------------------------------------------------- the readings


def before_agent(result: Json) -> list[Json]:
    """The tables as they were first read. The agent records its changes, so they can be undone."""
    tables: list[Json] = deepcopy(result["tables"])
    rows = {row["id"]: row for table in tables for row in table["rows"]}
    for change in reversed(result["decisions"]):
        if change["kind"] == "changed":
            rows[change["rowId"]]["cells"][change["column"]] = change["from"]
    return tables


def is_heading(cells: Sequence[str], roles: Sequence[str]) -> bool:
    """A row with nothing but a description is a heading inside the table, not a part."""
    if len(roles) <= 2 or "description" not in roles:
        return False
    filled = [i < len(cells) and bool(cells[i].strip()) for i in range(len(roles))]
    return filled == [role == "description" for role in roles]


def part_rows(tables: Sequence[Json]) -> dict[int, Values]:
    """The scored values of every part, by row id. Tables without part numbers are not parts lists."""
    found: dict[int, Values] = {}
    for table in tables:
        roles = [column["role"] for column in table["columns"]]
        if "part_number" not in roles:
            continue
        at = [roles.index(field) if field in roles else None for field in FIELDS]
        for row in table["rows"]:
            cells = row["cells"]
            if not is_heading(cells, roles):
                item, part, quantity = (cells[i] if i is not None and i < len(cells) else "" for i in at)
                found[row["id"]] = (item, part, quantity)
    return found


def pair(truth: Sequence[Values], read: Sequence[Values]) -> list[int | None]:
    """Match rows in page order so that as many values as possible agree. No partner gives None."""

    def gain(a: Values, b: Values) -> int:
        item, part, quantity = matches(a, b)
        # Rows with neither number in common are not the same row.
        return 4 * part + 2 * item + quantity if item or part else -1

    best = [[0] * (len(read) + 1) for _ in range(len(truth) + 1)]
    for i in reversed(range(len(truth))):
        for j in reversed(range(len(read))):
            best[i][j] = max(best[i + 1][j], best[i][j + 1], best[i + 1][j + 1] + gain(truth[i], read[j]))

    pairs: list[int | None] = []
    i = j = 0
    while i < len(truth):
        value = gain(truth[i], read[j]) if j < len(read) else -1
        if value > 0 and best[i][j] == best[i + 1][j + 1] + value:
            pairs.append(j)
            i, j = i + 1, j + 1
        elif j < len(read) and best[i][j] == best[i][j + 1]:
            j += 1
        else:
            pairs.append(None)
            i += 1
    return pairs


# ---------------------------------------------------------------- scoring


@dataclass(frozen=True)
class Score:
    """Counts for one table."""

    rows: int
    right: int
    right_before: int
    fields: tuple[int, int, int]
    missing: int
    extra: int
    fixed: int
    broken: int


def score(result: Json, truth: Sequence[Values]) -> Score:
    before = part_rows(before_agent(result))
    after = part_rows(result["tables"])
    ids = list(before)
    # The pairs come from the first reading and are used for both, so only the agent can change the score.
    pairs = pair(truth, list(before.values()))
    right = right_before = fixed = broken = 0
    fields = [0, 0, 0]
    for want, j in zip(truth, pairs, strict=True):
        if j is None:
            continue
        old = matches(want, before[ids[j]])
        new = matches(want, after.get(ids[j], ("", "", "")))
        right_before += all(old)
        right += all(new)
        for k, (was, now) in enumerate(zip(old, new, strict=True)):
            fields[k] += now
            fixed += now and not was
            broken += was and not now
    missing = pairs.count(None)
    extra = len(ids) - (len(truth) - missing)
    return Score(len(truth), right, right_before, (fields[0], fields[1], fields[2]), missing, extra, fixed, broken)


def margin(
    tables: Sequence[Score], measure: Callable[[Sequence[Score]], float], samples: int = SAMPLES, seed: int = 7
) -> tuple[float, float] | None:
    """A 95% interval from drawing the tables again at random, many times (a bootstrap).

    Whole tables are drawn, because the rows of one page tend to go wrong together. With fewer
    than ten tables, or when every table gives the same value, the interval would look more
    certain than it is, so there is none.
    """
    if len(tables) < 10 or len({measure([table]) for table in tables}) == 1:
        return None
    pick = random.Random(seed)
    values = sorted(measure(pick.choices(tables, k=len(tables))) for _ in range(samples))
    return values[int(0.025 * samples)], values[int(0.975 * samples) - 1]


def percent_right(tables: Sequence[Score]) -> float:
    return 100 * sum(t.right for t in tables) / sum(t.rows for t in tables)


# ---------------------------------------------------------------- the report


def load_readings(folder: Path) -> dict[str, Json]:
    readings = (json.loads(path.read_text(encoding="utf-8")) for path in sorted(folder.glob("*.json")))
    return {reading["image"]: reading for reading in readings}


def interval(limits: tuple[float, float] | None, signed: bool = False) -> str:
    form = "+.1f" if signed else ".1f"
    return f"95% margin {limits[0]:{form}} to {limits[1]:{form}}" if limits else "no margin yet"


def report(folder: Path, key: dict[str, list[Values]], fixes: Sequence[Json], expected: set[str]) -> str:
    agent, once = load_readings(folder / "agent"), load_readings(folder / "once")
    # Only tables read both ways, so that both are judged on the same rows.
    images = sorted(expected & agent.keys() & once.keys())
    lines = [f"{len(images)} of {len(expected)} tables have been read both ways."]
    if not images:
        return lines[0]
    if len(images) < len(expected):
        lines.append("NOT FINAL. Do not quote these numbers until every table has been read.")

    for title, truth in (("Corrected answer key", correct(key, fixes)), ("Answer key as published", key)):
        scores = {
            name: [score(readings[image]["result"], truth[image]) for image in images]
            for name, readings in (("One simple call", once), ("Agent", agent))
        }
        lines += ["", title]
        for name, tables in scores.items():
            rows = sum(t.rows for t in tables)
            each = ", ".join(
                f"{field.replace('_', ' ')} {100 * sum(t.fields[k] for t in tables) / rows:.1f}%"
                for k, field in enumerate(FIELDS)
            )
            lines += [
                f"  {name}: {sum(t.right for t in tables)} of {rows} rows right, "
                f"{percent_right(tables):.1f}% ({interval(margin(tables, percent_right))})",
                f"    {each}",
                f"    missing rows {sum(t.missing for t in tables)}, extra rows {sum(t.extra for t in tables)}",
            ]
        lines.append(f"  {compare(scores['One simple call'], scores['Agent'])}")
        changed = scores["Agent"]
        lines.append(
            f"  The agent's own changes: {sum(t.fixed for t in changed)} values fixed, "
            f"{sum(t.broken for t in changed)} broken"
        )

    failures = folder / "failed.jsonl"
    if failures.exists():
        failed = [json.loads(line) for line in failures.read_text(encoding="utf-8").splitlines() if line.strip()]
        ways = Counter(entry["way"] for entry in failed if entry["image"] in expected)
        lines += ["", f"Failed tries, not scored: one simple call {ways['once']}, agent {ways['agent']}"]
    return "\n".join(lines)


def compare(once: Sequence[Score], agent: Sequence[Score]) -> str:
    """The agent's lead in percentage points. Each table is compared with itself."""
    # One entry per table, holding both scores, so that a draw always keeps the two together.
    both = [Score(a.rows, a.right - o.right, 0, (0, 0, 0), 0, 0, 0, 0) for o, a in zip(once, agent, strict=True)]
    lead, limits = percent_right(both), margin(both, percent_right)
    return f"Agent minus one simple call: {lead:+.1f} points ({interval(limits, signed=True)})"


def main(arguments: Sequence[str]) -> None:
    if arguments not in ([], ["practice"]):
        raise SystemExit(__doc__)
    key = load_key(RESULTS / "answer-key.csv")
    fixes = json.loads((RESULTS / "key-fixes.json").read_text(encoding="utf-8"))
    practice = {image for image in key if image in PRACTICE}
    folder, expected = ("practice", practice) if arguments else ("test", set(key) - practice)
    print(report(RESULTS / folder, key, fixes, expected))


if __name__ == "__main__":
    main(sys.argv[1:])
