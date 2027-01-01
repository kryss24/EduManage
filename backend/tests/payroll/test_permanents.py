"""Relevé des permanents et retenue décidée par la direction."""

import pytest

from .pay_helpers import (
    MONDAY,
    SEPTEMBER,
    WEEK,
    at,
    cancel_salary,
    deduct,
    note,
    paid,
    read,
    refused,
    rules,
    slip,
    teach,
)

pytestmark = pytest.mark.django_db


@pytest.fixture
def month(direction, permanent, classroom, students, clock):
    """Quatre lundis de 3 h. Le 7 : 22 min de retard, après-midi sans pointage."""
    rules(direction, suggest_deductions=True)
    clock.move_to(at("18:00"))
    teach(direction, permanent, classroom, arrived="07:52")
    return permanent


def statement(client):
    return read(client, "permanents/", month=SEPTEMBER)["teachers"][0]


def test_missed_lessons_and_late_arrivals(direction, cashier, month, clock):
    row = statement(cashier)
    assert (row["planned_minutes"], row["missed_minutes"], row["late_minutes"]) == (720, 60, 22)
    assert row["missed"][0]["cause_label"] == "Aucun pointage."
    assert (row["proposed"], row["deduction"]) == (7_500, None)
    clock.move_to(at("18:00", MONDAY + WEEK))
    assert statement(cashier)["missed_minutes"] == 60  # aucune activité le 14 : jour férié ?
    note(direction, month, day=MONDAY + WEEK, status="ABSENT")
    assert statement(cashier)["missed_minutes"] == 240


def test_a_deduction_is_applied_once_decided(direction, cashier, month):
    assert slip(cashier, month)["total"] == 90_000  # rien n'est retenu sans décision
    assert deduct(cashier, month, 7_500).status_code == 403
    assert deduct(direction, month, 7_500, reason="").status_code == 400
    assert deduct(direction, month, 90_000).status_code == 400
    decided = deduct(direction, month, 5_000).json()
    assert (decided["deduction"], decided["deduction_reason"]) == (5_000, "Cours non fait")
    body = slip(cashier, month)
    assert [(line["kind"], line["amount"]) for line in body["lines"]] == [
        ("SALARY", 90_000),
        ("DEDUCTION", -5_000),
    ]
    receipt = paid(cashier, month)
    assert receipt["amount"] == 85_000
    refused(deduct(direction, month, 0), "salary_already_paid")
    assert cancel_salary(direction, receipt["id"]).status_code == 200
    assert deduct(direction, month, 0, reason="").json()["deduction"] == 0
    assert paid(cashier, month)["amount"] == 90_000


def test_the_cashier_can_still_adjust(direction, cashier, month):
    deduct(direction, month, 5_000)
    receipt = paid(cashier, month, amount=95_000)
    assert [line["amount"] for line in receipt["lines"]] == [90_000, -5_000, 10_000]


def test_nothing_is_proposed_by_default(direction, month):
    rules(direction, suggest_deductions=False)
    row = statement(direction)
    assert (row["missed_minutes"], row["proposed"]) == (60, 0)
    refused(deduct(direction, month, 1_000), "deductions_disabled")
