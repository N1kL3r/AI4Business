"""Load the archive of past quotes that parts are compared against (see matching.py)."""
from __future__ import annotations

from pathlib import Path

import pandas as pd

REQUIRED = ("part_number", "description", "price")
OPTIONAL = ("currency", "quoted_date", "customer", "quote_id", "quantity", "unit", "record_type")

# Other names for the same columns, e.g. in the owner's export of 13 December 2026.
ALIASES = {
    "description_text": "description", "scaled_price": "price", "date_approx": "quoted_date",
    "customer_code": "customer", "record_id": "quote_id", "unit_convention": "unit",
}


def load_history(path: str | Path) -> list[dict]:
    """Read a CSV (or Excel) file with one row per past quote.

    Needs the columns part_number, description and price (or the other names in ALIASES). The optional columns
    currency, quoted_date, customer, quote_id, quantity, unit and record_type are kept so a match can be traced to the original quote; `source_row` is the row
    number in the file (header = row 1). Rows without a part number or with a price that is not a number are skipped.
    """
    path = Path(path)
    df = pd.read_excel(path) if path.suffix.lower() in (".xlsx", ".xls") else pd.read_csv(path)
    df.columns = [str(c).strip().lower() for c in df.columns]
    df = df.rename(columns={a: c for a, c in ALIASES.items() if a in df.columns and c not in df.columns})
    missing = [c for c in REQUIRED if c not in df.columns]
    if missing:
        raise ValueError(f"{path.name} is missing the column(s): {', '.join(missing)}")
    df["source_row"] = df.index + 2
    df["price"] = pd.to_numeric(df["price"], errors="coerce")
    df["part_number"] = df["part_number"].astype("string").str.strip()
    df = df.dropna(subset=["part_number", "price"])
    df = df[(df["part_number"] != "") & ~df["part_number"].str.startswith("#")]
    if "quote_id" in df.columns:  # note rows such as "#NOTE"
        df = df[~df["quote_id"].astype("string").fillna("").str.startswith("#")]
    df["description"] = df["description"].fillna("").astype(str)
    if "quantity" in df.columns:  # 1.0 -> "1"
        q = pd.to_numeric(df["quantity"], errors="coerce")
        df["quantity"] = q.map(lambda v: f"{v:g}", na_action="ignore").fillna(df["quantity"].astype("string"))
    for c in OPTIONAL:
        df[c] = df[c].astype("string").fillna("") if c in df.columns else ""
    return df[[*REQUIRED, *OPTIONAL, "source_row"]].to_dict("records")
