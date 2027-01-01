"""Le salaire d'un vacataire : ce qui est payé, figé, rendu et corrigé."""

import pytest

from apps.payroll.models import HourCorrection, SalaryLine, TeachingHour
from apps.payroll.payslip import amount_for
from tests.reports.document_helpers import text_of

from .pay_helpers import (
    MONDAY,
    OCTOBER,
    WEEK,
    at,
    cancel_salary,
    correct,
    decide,
    ids,
    paid,
    pay,
    refused,
    slip,
    states,
    teach,
    validate,
)

pytestmark = pytest.mark.django_db
OCTOBER_LESSON = MONDAY + 4 * WEEK  # lundi 5 octobre


@pytest.fixture
def morning(direction, hourly, classroom, students, clock):
    """Deux heures validées en septembre : 3 000 F."""
    clock.move_to(at("12:00"))
    teach(direction, hourly, classroom)
    validate(direction, hourly)
    return hourly


def lines(body):
    return [(line["kind"], line["minutes"], line["amount"]) for line in body["lines"]]


def test_rounding():
    assert [amount_for(m, 1500) for m in (120, 50, 1, -50)] == [3000, 1250, 25, -1250]
    assert amount_for(50, 1000) == 833
    assert amount_for(-50, 1000) == -833


def test_pay_validated_hours_only(direction, cashier, hourly, classroom, students, clock):
    clock.move_to(at("18:00"))
    refused(pay(cashier, hourly), "nothing_to_pay")
    teach(direction, hourly, classroom)
    assert slip(cashier, hourly)["pending_minutes"] == 120
    refused(pay(cashier, hourly), "hours_pending")
    validate(direction, hourly)
    body = slip(cashier, hourly)
    assert (body["is_hourly"], body["total"], lines(body)) == (
        True,
        3_000,
        [("HOURS", 120, 3_000)],
    )
    refused(pay(cashier, hourly, amount=10_000), "amount_changed")
    receipt = paid(cashier, hourly, amount=3_000)
    assert (receipt["amount"], lines(receipt)) == (3_000, [("HOURS", 120, 3_000)])


def test_paid_hours_are_frozen_until_the_salary_is_cancelled(direction, morning):
    receipt = paid(direction, morning)
    first = ids()[0]
    refused(decide(direction, [first], "REJECTED", "Erreur"), "hour_already_paid")
    morning.hourly_rate = 9_999
    morning.save()
    assert SalaryLine.objects.get().amount == 3_000
    assert cancel_salary(direction, receipt["id"]).status_code == 200
    assert TeachingHour.objects.filter(salary__isnull=False).count() == 0
    assert decide(direction, [first], "REJECTED", "Erreur").status_code == 204
    morning.hourly_rate = 1_500
    morning.save()
    assert paid(direction, morning)["amount"] == 1_500


def test_a_correction_goes_to_the_next_salary(direction, morning, classroom, clock):
    first = ids()[0]
    refused(correct(direction, first), "hour_not_paid")
    september = paid(direction, morning)
    assert correct(direction, first).status_code == 204
    refused(correct(direction, first), "already_corrected")
    clock.move_to(at("12:00", OCTOBER_LESSON))
    teach(direction, morning, classroom, day=OCTOBER_LESSON)
    validate(direction, morning, OCTOBER)
    body = slip(direction, morning, OCTOBER)
    assert lines(body) == [("HOURS", 120, 3_000), ("CORRECTION", -60, -1_500)]
    assert body["lines"][1]["label"] == "Correction de septembre 2026 : 1 h en trop"
    october = paid(direction, morning, OCTOBER)
    assert october["amount"] == 1_500
    url = f"/api/payroll/corrections/{first}/"
    refused(direction.delete(url), "hour_already_paid")
    refused(cancel_salary(direction, september["id"]), "salary_corrected_later")
    assert cancel_salary(direction, october["id"]).status_code == 200
    assert cancel_salary(direction, september["id"]).status_code == 200
    assert not HourCorrection.objects.exists()  # l'heure se décide de nouveau


def test_a_forgotten_hour_is_added(direction, hourly, classroom, students, clock):
    clock.move_to(at("18:00"))
    teach(direction, hourly, classroom)
    validate(direction, hourly)
    paid(direction, hourly)
    forgotten = TeachingHour.objects.get(status="NOT_COUNTED")
    assert correct(direction, forgotten.pk, "Carte oubliée").status_code == 204
    clock.move_to(at("12:00", OCTOBER_LESSON))
    body = slip(direction, hourly, OCTOBER)
    assert (lines(body), body["total"]) == ([("CORRECTION", 60, 1_500)], 1_500)
    assert direction.delete(f"/api/payroll/corrections/{forgotten.pk}/").status_code == 204
    assert slip(direction, hourly, OCTOBER)["total"] == 0


def test_hours_given_after_the_payment(direction, morning, classroom, clock):
    """Payé le 7 : les heures du 14 septembre partent avec le salaire d'octobre."""
    paid(direction, morning)
    clock.move_to(at("12:00", MONDAY + WEEK))
    teach(direction, morning, classroom, day=MONDAY + WEEK)
    assert states(direction, morning)[-1][1] == "PENDING"
    clock.move_to(at("12:00", OCTOBER_LESSON))
    refused(pay(direction, morning, OCTOBER), "hours_pending")
    validate(direction, morning)
    body = slip(direction, morning, OCTOBER)
    assert lines(body) == [("LATE_HOURS", 120, 3_000)]
    assert body["lines"][0]["label"] == "Heures de septembre 2026, après le versement"
    paid(direction, morning, OCTOBER)
    assert not TeachingHour.objects.filter(status="VALIDATED", salary__isnull=True).exists()


def test_an_unpaid_month_is_not_mixed_with_the_next(direction, morning, clock):
    clock.move_to(at("12:00", OCTOBER_LESSON))
    assert slip(direction, morning, OCTOBER)["lines"] == []
    assert slip(direction, morning)["total"] == 3_000


def test_the_teacher_reads_the_detail(direction, teacher, morning):
    salary = paid(direction, morning)
    mine = teacher.get("/api/teachers/me/salaries/").json()["results"][0]
    assert lines(mine) == [("HOURS", 120, 3_000)]
    response = teacher.get(f"/api/teachers/me/salaries/{salary['id']}/receipt.pdf")
    assert response.status_code == 200
    receipt = text_of(response.content)
    assert "Heures validées : 2 h" in receipt


def test_without_hour_tracking_the_amount_is_typed(direction, morning, premium):
    premium.plan = "STANDARD"
    premium.save()
    body = slip(direction, morning)
    assert (body["is_hourly"], body["lines"], body["total"]) == (False, [], None)
    assert paid(direction, morning, amount=12_000)["amount"] == 12_000
