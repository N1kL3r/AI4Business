"""Compare a new inquiry's parts against a history of past quotes.

Three possible outcomes per part, in order of confidence:
  - exact: the part number matches a past quote exactly (every past quote of that part is listed)
  - similar: no exact match, but the description is close to something quoted before (found with TF-IDF
    text similarity). A different part, so a person must check it.
  - none: nothing close enough was found -- we say so, we never guess a price

Each item also gets `past_quotes`: the past quotes behind the result, with their quote id, customer, date and
row in the history file, so every reference price can be traced back to where it came from.
"""
from __future__ import annotations

import re

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from .checks import Issue
from .schema import Field, Status

# How similar a description must be (0 to 1) before we offer it as "similar".
# Tune this once real history data is loaded.
SIMILARITY_THRESHOLD = 0.5
MAX_SIMILAR = 3  # how many similar past quotes to list per part


PIECE_UNITS = {"EA", "PC", "PCS", "PIECE", "PIECES"}


def _month_index(date) -> int | None:
    """'2025-06' or '2025-06-16' -> months since year 0, to compare and subtract dates by month."""
    m = re.match(r"\s*(\d{4})-(\d{1,2})", str(date or ""))
    return int(m.group(1)) * 12 + int(m.group(2)) - 1 if m else None


def before_date(history: list[dict], inquiry_date) -> list[dict]:
    """Only past quotes from months before the inquiry month: what the sales team could have known then.
    Quotes without a readable date are left out, because we cannot tell whether they came earlier."""
    cutoff = _month_index(inquiry_date)
    if cutoff is None:
        return history
    return [h for h in history if (m := _month_index(h.get("quoted_date"))) is not None and m < cutoff]


def owner_rule(tier: str, age_months: int | None) -> str:
    """The owner's rule (phone call, 13 December 2026) for what a past quote is good for."""
    if tier == "similar":
        return "a reference for the process, not for the price"
    if age_months is None:
        return "age unknown: check the date before using the price"
    if age_months < 12:
        return "usable as a price anchor (less than one year old)"
    if age_months < 24:
        return "recalculate material price and exchange rate (one to two years old)"
    return "only a reference for the process (more than two years old)"


def _unit(value) -> str:
    u = str(value or "").strip().upper()
    return "EA" if u in PIECE_UNITS else u


def _normalize(part_number) -> str:
    return str(part_number or "").strip().upper()


def _set_none(item: dict, note: str) -> None:
    item["match_tier"] = Field(value="none", status=Status.INFERRED, note=note)
    item["matched_part_number"] = Field(status=Status.MISSING)
    item["reference_price"] = Field(status=Status.MISSING)
    item["past_quotes"] = Field(value=[], status=Status.MISSING)


def _newest(quote: dict) -> tuple:
    """Sort key that puts the newest quote first (ISO dates sort as text)."""
    d = quote.get("quoted_date") or ""
    return tuple(-ord(c) for c in d), -(quote.get("source_row") or 0)


def _money(quote: dict) -> str:
    return f"{quote['price']:g} {quote.get('currency') or ''}".strip()


def _origin(quote: dict) -> str:
    """Short human-readable pointer to the original quote."""
    parts = [quote.get("quote_id"), quote.get("customer"), quote.get("quoted_date")]
    return ", ".join(str(p) for p in parts if p) or f"row {quote.get('source_row', '?')}"


def match_items(items: list[dict], history: list[dict], inquiry_date=None) -> list[dict]:
    """Add reference_price, matched_part_number, match_tier and past_quotes to every item,
    by comparing it against a list of past quotes (the "history").

    With `inquiry_date` (YYYY-MM or YYYY-MM-DD), only quotes from months before it are used, and every
    past quote gets its age in months (`age_months`).

    Each entry in `history` should look like:
        {"part_number": "G42D2365", "description": "OUTER BUSH ECCENTRIC", "price": 420}
    plus, if known, currency, quoted_date, customer, quote_id, quantity and source_row (see history.py).
    Entries without a part number or price are ignored.
    """
    history = [h for h in history if h.get("part_number") and h.get("price") is not None]
    if inquiry_date:
        now = _month_index(inquiry_date)
        history = [{**h, "age_months": now - _month_index(h["quoted_date"])} for h in before_date(history, inquiry_date)]
    if not history:
        for item in items:
            _set_none(item, "no history available")
        return items

    # Descriptions can only be compared if the history has usable words in them.
    vectorizer, history_vectors = TfidfVectorizer(), None
    try:
        history_vectors = vectorizer.fit_transform([h.get("description") or "" for h in history])
    except ValueError:  # empty vocabulary: no entry has any usable description
        pass

    for item in items:
        part_number = _normalize(item["part_number"].value)
        description = item["description"].value or ""

        # Tier 1: exact part number match. List every past quote of this part, newest first.
        exact = [h for h in history if part_number and _normalize(h["part_number"]) == part_number]
        if exact:
            exact.sort(key=lambda h: (h.get("quoted_date") or "", h.get("source_row") or 0), reverse=True)
            latest, prices = exact[0], [h["price"] for h in exact]
            note = f"latest of {len(exact)} past quotes ({min(prices):g} to {max(prices):g})" if len(exact) > 1 \
                else "price from the matched past quote"
            item["match_tier"] = Field(value="exact", status=Status.INFERRED,
                                       note="same part number as a past quote")
            item["matched_part_number"] = Field(value=latest["part_number"], status=Status.INFERRED)
            item["reference_price"] = Field(value=latest["price"], status=Status.INFERRED, note=note)
            item["past_quotes"] = Field(value=[{**h, "similarity": 1.0} for h in exact], status=Status.INFERRED)
            continue

        # Tier 2: similar description (TF-IDF cosine similarity)
        ranked = []
        if description and history_vectors is not None:
            scores = cosine_similarity(vectorizer.transform([description]), history_vectors)[0]
            ranked = sorted(((float(s), i) for i, s in enumerate(scores)), reverse=True)
        best_score = ranked[0][0] if ranked else 0.0

        if best_score >= SIMILARITY_THRESHOLD:
            similar, seen = [], set()  # best-scoring part first, each part once with its newest quote
            for s, i in sorted(ranked, key=lambda r: (-round(r[0], 6), _newest(history[r[1]]))):
                if s < SIMILARITY_THRESHOLD or len(similar) == MAX_SIMILAR:
                    break
                if _normalize(history[i]["part_number"]) not in seen:
                    seen.add(_normalize(history[i]["part_number"]))
                    similar.append({**history[i], "similarity": round(s, 2)})
            best = similar[0]
            note = f"description similarity {best_score:.2f}; a different part, check before using"
            item["match_tier"] = Field(value="similar", status=Status.NEEDS_REVIEW, note=note)
            item["matched_part_number"] = Field(value=best["part_number"], status=Status.NEEDS_REVIEW, note=note)
            item["reference_price"] = Field(value=best["price"], status=Status.NEEDS_REVIEW,
                                            note="price of the closest similar past quote, not of this part")
            item["past_quotes"] = Field(value=similar, status=Status.NEEDS_REVIEW)
        else:
            # Tier 3: nothing close enough -- say so, never invent a number
            _set_none(item, f"no past quote close enough (best score {best_score:.2f})")

    return items


def match_issues(items: list[dict]) -> list[Issue]:
    """One line per part saying what was found in the archive and where."""
    issues = []
    for n, item in enumerate(items, 1):
        if "match_tier" not in item:
            continue
        where = f"line {n} ({item['part_number'].value or '?'})"
        tier, quotes = item["match_tier"].value, item["past_quotes"].value or []
        if tier in ("exact", "similar"):
            q = quotes[0]
            age = q.get("age_months")
            rule = f" Owner rule: {owner_rule(tier, age)}." if "age_months" in q else ""
            old_ = f", {age} months old" if age is not None else ""
        if tier == "exact":
            prices = [p["price"] for p in quotes]
            span = f", range {min(prices):g} to {max(prices):g}" if len(quotes) > 1 else ""
            issues.append(Issue(where, "past_quotes", "info",
                                f"Quoted {len(quotes)} time(s) before{span}. Latest: {_money(q)} "
                                f"({_origin(q)}{old_}).{rule}"))
        elif tier == "similar":
            issues.append(Issue(where, "past_quotes", "check",
                                f"No past quote for this part number. Closest is {q['part_number']} "
                                f"({q['description']}) at {_money(q)} ({_origin(q)}{old_}): a different part, "
                                f"check before using its price.{rule}"))
        else:
            issues.append(Issue(where, "past_quotes", "info", "No similar past quote found."))
            continue
        mine, theirs = _unit(item["unit"].value if "unit" in item else None), _unit(q.get("unit"))
        if mine and theirs and mine != theirs:
            issues.append(Issue(where, "past_quotes", "check",
                                f"Unit differs: the past price is per {theirs}, this line is per {mine}. "
                                "Convert before comparing prices."))
    return issues


def _key(name) -> str:
    return "".join(c for c in str(name or "").lower() if c.isalnum())


def _code(key: str) -> str:
    """'customert' -> 't', so the masked name 'Customer T' matches the customer code 'T' in the owner's file."""
    return key[len("customer"):] if key.startswith("customer") and len(key) > len("customer") else key


def same_customer(a, b) -> bool:
    """'Customer T', 'customer t (Australia)', 'CUSTOMER T' and the code 'T' are one customer.
    Short names must match exactly."""
    a, b = _key(a), _key(b)
    if not a or not b:
        return False
    return a == b or _code(a) == _code(b) or (min(len(a), len(b)) >= 5 and (a in b or b in a))


def match_customer(items: list[dict], history: list[dict], customer, inquiry_date=None) -> list[dict]:
    """For a known customer, add `customer_price`: what we last quoted this customer for the same part.

    Same part number only (a similar part is not a loyal-customer price). Sets nothing but a missing field
    when the customer is unknown or has never been quoted this part, so the app can say so.
    """
    if inquiry_date:
        now = _month_index(inquiry_date)
        history = [{**h, "age_months": now - _month_index(h["quoted_date"])} for h in before_date(history, inquiry_date)]
    mine = [h for h in history if same_customer(h.get("customer"), customer)]
    for item in items:
        pn = _normalize(item["part_number"].value)
        own = [h for h in mine if pn and _normalize(h["part_number"]) == pn]
        if not own:
            item["customer_price"] = Field(status=Status.MISSING)
            item["customer_quotes"] = Field(value=[], status=Status.MISSING)
            continue
        own.sort(key=lambda h: (h.get("quoted_date") or "", h.get("source_row") or 0), reverse=True)
        item["customer_price"] = Field(value=own[0]["price"], status=Status.INFERRED,
                                       note=f"last quoted to this customer ({_origin(own[0])})")
        item["customer_quotes"] = Field(value=own, status=Status.INFERRED)
    return items


def customer_issues(items: list[dict], customer) -> list[Issue]:
    issues = []
    for n, item in enumerate(items, 1):
        q = (item.get("customer_quotes").value if "customer_quotes" in item else None) or []
        if q:
            where = f"line {n} ({item['part_number'].value or '?'})"
            issues.append(Issue(where, "customer_price", "info",
                                f"Last quoted to {q[0].get('customer') or customer}: {_money(q[0])} ({_origin(q[0])}). "
                                "Check whether special terms apply."))
    return issues
