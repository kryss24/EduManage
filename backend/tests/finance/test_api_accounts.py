"""Situation des élèves, historique et synthèse."""

import datetime

import pytest

from apps.academics.models import AcademicYear
from apps.tenants.models import SchoolSettings
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import AcademicYearFactory, EnrollmentFactory, PaymentFactory

from .payment_helpers import STUDENTS, SUMMARY, TODAY, URL, account, make_config, make_paying_class

pytestmark = pytest.mark.django_db


def at(*parts):
    return datetime.datetime(*parts, tzinfo=datetime.UTC)


@pytest.fixture(autouse=True)
def frozen(monkeypatch):
    """1er décembre 2026, 11 h à Douala."""
    clock = {"now": at(2026, 12, 1, 10)}
    monkeypatch.setattr("django.utils.timezone.now", lambda: clock["now"])
    return clock


def test_account_of_a_student(cashier, school, paying):
    installments, student = paying
    PaymentFactory(installment=installments[0], student=student, amount=50_000)
    PaymentFactory(installment=installments[1], student=student, amount=25_000)
    PaymentFactory(installment=installments[1], student=student, amount=5_000, cancelled=True)
    data = account(cashier, student).json()
    assert [
        (i["label"], i["paid_amount"], i["remaining_amount"], i["status"])
        for i in data["installments"]
    ] == [
        ("Inscription", 50_000, 0, "PAID"),
        ("Tranche 1", 25_000, 35_000, "OVERDUE"),
        ("Tranche 2", 0, 40_000, "PENDING"),
    ]
    assert (data["total_due"], data["total_paid"], data["total_remaining"]) == (
        150_000,
        75_000,
        75_000,
    )
    assert (data["overall_status"], data["reference_date"]) == ("OVERDUE", "2026-12-01")
    assert (data["school_name"], data["is_year_archived"]) == (school.name, False)
    assert (data["classroom_name"], data["matricule"]) == ("CP1", student.matricule)
    assert len(data["payments"]) == 3


def test_overdue_starts_at_local_midnight(cashier, frozen, paying):
    """L'échéance est le 15 novembre ; Douala a une heure d'avance sur UTC."""
    student = paying[1]

    def status():
        return account(cashier, student).json()["installments"][1]["status"]

    frozen["now"] = at(2026, 11, 15, 22, 59, 59)  # 23 h 59 à Douala
    assert status() == "PENDING"
    frozen["now"] = at(2026, 11, 15, 23)  # minuit à Douala, encore le 15 en UTC
    assert status() == "OVERDUE"
    SchoolSettings.objects.create(school=student.school, overdue_grace_days=5)
    assert status() == "PENDING"


def test_account_without_config_or_enrollment(cashier, school, paying):
    unconfigured = make_student(make_classroom(school, "SIL"))
    data = account(cashier, unconfigured).json()
    assert (data["has_fee_config"], data["overall_status"]) == (False, "UNCONFIGURED")
    assert (data["installments"], data["total_due"]) == ([], 0)
    past = AcademicYearFactory(school=school, start_date="2025-09-01", end_date="2026-06-30")
    assert account(cashier, unconfigured, academic_year=past.id).status_code == 404
    old_class = make_classroom(school, "Petite", year=past)
    EnrollmentFactory(student=unconfigured, classroom=old_class)
    shown = account(cashier, unconfigured, academic_year=past.id).json()
    assert shown["classroom_name"] == "Petite"


def test_students_list(cashier, school):
    installments, students = make_paying_class(school, students=4)
    for student, amounts in zip(
        students, [(50_000, 60_000, 40_000), (50_000, 60_000), (50_000,)], strict=False
    ):
        for installment, amount in zip(installments, amounts, strict=False):
            PaymentFactory(installment=installment, student=student, amount=amount)
    lone = make_student(make_classroom(school, "SIL"))
    make_student(installments[0].fee_config.classroom, is_active=False)
    data = cashier.get(STUDENTS).json()
    assert data["count"] == 5
    assert {r["student"]: r["overall_status"] for r in data["results"]} == dict(
        zip(
            map(str, [s.id for s in [*students, lone]]),
            ["PAID", "PARTIAL", "OVERDUE", "OVERDUE", "UNCONFIGURED"],
            strict=True,
        )
    )
    assert [c["name"] for c in data["classrooms"]] == ["CP1", "SIL"]
    assert data["available_years"][0]["is_active"] and data["reference_date"] == str(TODAY)

    def count(**params):
        return cashier.get(STUDENTS, params).json()["count"]

    assert count(status="OVERDUE") == 2
    assert count(classroom=lone.enrollments.get().classroom_id) == 1
    assert count(search=students[0].matricule) == 1
    assert count(search=f"prénom {students[0].last_name.split()[-1]}") >= 1
    assert count(search="' OR 1=1 --") == 0
    assert len(cashier.get(STUDENTS, {"page_size": 2}).json()["results"]) == 2
    assert cashier.get(STUDENTS, {"status": "X"}).status_code == 400
    row = cashier.get(STUDENTS, {"status": "OVERDUE", "search": students[3].matricule}).json()
    assert row["results"][0]["overdue_installments_count"] == 2


def test_FIN_03_summary(cashier, school):
    installments, (first, second, gone) = make_paying_class(school, students=3)
    PaymentFactory(installment=installments[0], student=first, amount=50_000)
    PaymentFactory(
        installment=installments[1], student=first, amount=10_100, paid_at=at(2026, 11, 30, 12)
    )
    # 30 novembre à 23 h 30 UTC : déjà le 1er décembre à Douala.
    PaymentFactory(
        installment=installments[1], student=second, amount=700, paid_at=at(2026, 11, 30, 23, 30)
    )
    PaymentFactory(installment=installments[0], student=second, amount=900, cancelled=True)
    PaymentFactory(
        installment=installments[0], student=gone, amount=30_000, paid_at=at(2026, 9, 10)
    )
    type(gone).objects.filter(pk=gone.pk).update(is_active=False)
    data = cashier.get(SUMMARY).json()
    assert (data["today_collected"], data["month_collected"]) == (50_700, 50_700)
    # Deux élèves à 150 000 F, plus ce qu'a versé celui qui est parti.
    assert data["total_expected"] == 330_000
    assert data["total_collected"] == 90_800
    assert data["total_remaining"] == 239_200
    assert data["collection_rate"] == 27.5
    # Retards : 49 900 pour le premier ; 50 000 et 59 300 pour le second.
    assert (data["overdue_amount"], data["overdue_students_count"]) == (159_200, 2)
    assert (data["active_payments_count"], data["cancelled_payments_count"]) == (4, 1)
    other = make_classroom(school, "SIL")
    empty = cashier.get(SUMMARY, {"classroom": other.id}).json()
    assert (empty["total_expected"], empty["collection_rate"]) == (0, 0)
    assert empty["today_collected"] == 0


def test_daily_total_includes_other_years(cashier, school, paying):
    past = AcademicYearFactory(school=school, start_date="2025-09-01", end_date="2026-06-30")
    old_class = make_classroom(school, "Petite", year=past)
    PaymentFactory(installment=make_config(old_class)[0], amount=7_000)
    assert cashier.get(SUMMARY).json()["today_collected"] == 7_000
    current = AcademicYear.objects.get(is_active=True)
    scoped = cashier.get(SUMMARY, {"academic_year": current.id}).json()
    assert scoped["today_collected"] == 0


def test_school_without_year(cashier):
    summary = cashier.get(SUMMARY).json()
    assert (summary["academic_year"], summary["classrooms"], summary["total_expected"]) == (
        None,
        [],
        0,
    )
    assert cashier.get(STUDENTS).json()["count"] == 0


def test_history_filters(cashier, school, paying):
    installments, student = paying
    PaymentFactory(
        installment=installments[0], student=student, amount=5_000, paid_at=at(2026, 9, 9, 23, 30)
    )
    late = PaymentFactory(
        installment=installments[1],
        student=student,
        amount=1_000,
        note="Virement tante",
        paid_at=at(2026, 9, 11, 8),
        cancelled=True,
    )

    def amounts(**params):
        return [p["amount"] for p in cashier.get(URL, params).json()["results"]]

    assert amounts() == [1_000, 5_000]
    assert amounts(ordering="-amount") == [5_000, 1_000]
    assert amounts(status="CANCELLED") == [1_000]
    # 9 septembre 23 h 30 UTC est le 10 à Douala.
    assert amounts(date_from="2026-09-10", date_to="2026-09-10") == [5_000]
    assert amounts(date_to="2026-09-09") == []
    assert amounts(search=late.receipt.number) == [1_000]
    assert amounts(search="tante") == [1_000]
    assert amounts(search="' OR 1=1 --") == []
    assert amounts(classroom=installments[0].fee_config.classroom_id) == [1_000, 5_000]
    assert amounts(entry_type="EXPENSE") == [] and len(amounts(entry_type="INCOME")) == 2
    for wrong in ({"ordering": "cashier__password"}, {"date_from": "x"}, {"status": "X"}):
        assert cashier.get(URL, wrong).status_code == 400


def test_reads_do_not_grow_queries(cashier, school, django_assert_max_num_queries):
    for number in range(6):
        installments, students = make_paying_class(school, f"C{number}", students=3)
        for student in students:
            PaymentFactory(installment=installments[0], student=student)
    for url, limit in ((URL, 5), (STUDENTS, 12), (SUMMARY, 14)):
        with django_assert_max_num_queries(limit):
            assert cashier.get(url).status_code == 200
