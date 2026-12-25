"""Mois de salaire : une date, toujours le premier jour, écrite `AAAA-MM`."""

from __future__ import annotations

import datetime
import re

_FORMAT = re.compile(r"(20\d{2})-(0[1-9]|1[0-2])", re.ASCII)
_NAMES = (
    "janvier février mars avril mai juin juillet août septembre octobre novembre décembre"
).split()


def parse_month(text: str) -> datetime.date:
    """`2026-12` → 1er décembre 2026. Lève `ValueError` sinon."""
    match = _FORMAT.fullmatch(text)
    if match is None:
        raise ValueError("Mois invalide.")
    return datetime.date(int(match[1]), int(match[2]), 1)


def format_month(month: datetime.date) -> str:
    return f"{month:%Y-%m}"


def month_label(month: datetime.date) -> str:
    return f"{_NAMES[month.month - 1]} {month.year}"


def add_months(month: datetime.date, count: int) -> datetime.date:
    """Premier jour du mois situé `count` mois plus loin (ou plus tôt)."""
    years, index = divmod(month.year * 12 + month.month - 1 + count, 12)
    return datetime.date(years, index + 1, 1)
