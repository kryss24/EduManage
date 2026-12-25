"""Moyennes et règles de notation : fonctions pures."""

import random
from decimal import Decimal as D

import pytest

from apps.grades.calculations import (
    GradingPolicy,
    annual_average,
    mean,
    rank_averages,
    sequence_average,
    trimester_average,
)
from apps.tenants.models import SchoolSettings


@pytest.mark.parametrize(
    ("grades", "expected"),
    [
        ([], None),
        ([(D("13.25"), 3)], D("13.25")),
        ([(D("10"), 1), (D("16"), 3)], D("14.50")),
        ([(D("0"), 4), (D("0"), 1)], D("0.00")),
        ([(D("20"), 4), (D("20"), 1)], D("20.00")),
        # 12,005 et 12,125 : le 5 monte, là où l'arrondi bancaire descendrait.
        ([(D("12"), 1), (D("12.01"), 1)], D("12.01")),
        ([(D("12"), 1), (D("12.25"), 1)], D("12.13")),
        ([(D("10"), 1), (D("10"), 1), (D("11"), 1)], D("10.33")),
    ],
)
def test_sequence_average(grades, expected):
    assert sequence_average(grades) == expected


def test_sequence_average_properties():
    rng = random.Random(7)
    for _ in range(300):
        grades = [
            (D(rng.randrange(0, 81)) / 4, rng.randrange(1, 6)) for _ in range(rng.randrange(1, 12))
        ]
        average = sequence_average(grades)
        values = [value for value, _ in grades]
        assert min(values) <= average <= max(values)
        shuffled = rng.sample(grades, len(grades))
        assert sequence_average(shuffled) == average
        assert sequence_average([(v, c * 3) for v, c in grades]) == average


def test_trimester_average_needs_both_sequences():
    assert trimester_average(D("12"), D("13")) == D("12.50")
    assert trimester_average(D("12"), None) is None
    assert trimester_average(None, D("13")) is None


def test_annual_average_skips_missing_sequences():
    assert annual_average([D("12"), None, D("15"), None]) == D("13.50")
    assert annual_average([None, None]) is None
    assert mean([]) is None


def make_policy(**fields):
    return GradingPolicy.from_settings(SchoolSettings(**fields))


def test_policy_follows_the_school_settings():
    policy = make_policy(
        pass_threshold=D("12"),
        grade_step=D("0.5"),
        appreciation_bands=[{"min": 0, "label": "À revoir"}, {"min": 12.5, "label": "Bien"}],
    )
    assert policy.follows_step(D("12.5")) and not policy.follows_step(D("12.25"))
    assert [policy.pass_status(v) for v in (D("11.99"), D("12"), None)] == ["FAIL", "PASS", None]
    assert [policy.appreciation(v) for v in (D("12.49"), D("12.50"), D("0"), None)] == [
        "À revoir",
        "Bien",
        "À revoir",
        None,
    ]


def test_default_policy():
    policy = make_policy()
    assert (policy.pass_threshold, policy.grade_step) == (10, D("0.25"))
    assert policy.appreciation(D("16")) == "Excellent"


@pytest.mark.parametrize(
    ("averages", "ranks"),
    [
        ([], []),
        (["12"], [1]),
        (["15", "12", "12", "9"], [1, 2, 2, 4]),
        (["12", "12", "9"], [1, 1, 3]),
        ([None, "9", "15"], [None, 2, 1]),
        ([None, None], [None, None]),
    ],
)
def test_rank_averages(averages, ranks):
    values = {key: value and D(value) for key, value in enumerate(averages)}
    assert list(rank_averages(values).values()) == ranks
