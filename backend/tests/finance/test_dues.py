"""Statuts et taux de recouvrement : fonctions pures."""

import datetime

import pytest

from apps.finance.dues import collection_rate, installment_status, overall_status

DUE = datetime.date(2026, 11, 15)


@pytest.mark.parametrize(
    ("paid", "days", "grace", "expected"),
    [
        (0, 0, 0, "PENDING"),
        (1, 0, 0, "PARTIAL"),
        (99, 1, 0, "OVERDUE"),
        (0, 1, 0, "OVERDUE"),
        (100, 30, 0, "PAID"),
        (0, 5, 5, "PENDING"),
        (0, 6, 5, "OVERDUE"),
    ],
)
def test_installment_status(paid, days, grace, expected):
    today = DUE + datetime.timedelta(days=days)
    assert installment_status(100, paid, DUE, today, grace) == expected


@pytest.mark.parametrize(
    ("statuses", "paid", "expected"),
    [
        ([], 0, "UNCONFIGURED"),
        (["PAID", "PAID"], 9, "PAID"),
        (["PAID", "OVERDUE", "PENDING"], 9, "OVERDUE"),
        (["PAID", "PENDING"], 9, "PARTIAL"),
        (["PENDING", "PENDING"], 0, "PENDING"),
    ],
)
def test_overall_status(statuses, paid, expected):
    assert overall_status(statuses, paid) == expected


@pytest.mark.parametrize(
    ("collected", "expected", "rate"),
    [
        (0, 0, 0.0),
        (0, 150_000, 0.0),
        (680_000, 4_350_000, 15.6),
        (680_000, 2_175_000, 31.3),
        (1, 8, 12.5),
        (45, 10_000, 0.5),  # 0,45 : le 5 monte
        (999_999_999, 1_000_000_000, 99.9),  # jamais 100 % s'il manque un franc
        (2 * 10**12, 2 * 10**12, 100.0),
    ],
)
def test_FIN_03_collection_rate_is_exact(collected, expected, rate):
    assert collection_rate(collected, expected) == rate
