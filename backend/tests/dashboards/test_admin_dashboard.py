"""Tableau de bord de la direction : chiffres exacts et cohérents."""

import datetime

import pytest

from apps.academics.models import Student
from apps.grades.models import ReportCard
from tests.academics.student_helpers import make_student
from tests.factories import (
    AcademicYearFactory,
    ClassroomFactory,
    PaymentFactory,
    SalaryPaymentFactory,
    TeacherFactory,
)
from tests.finance.payment_helpers import SUMMARY, make_config, pay
from tests.finance.salary_helpers import BALANCE, RECOVERY

pytestmark = pytest.mark.django_db

URL = "/api/dashboards/admin/"


def read(client, **params):
    response = client.get(URL, params)
    assert response.status_code == 200, response.json()
    return response.json()


def test_headcounts_and_averages(direction, scene, school):
    TeacherFactory(school=school, is_active=False)
    data = read(direction)
    assert (data["students_count"], data["girls_count"], data["boys_count"]) == (4, 2, 2)
    assert (data["classrooms_count"], data["teachers_count"]) == (2, 2)
    # (12 + 15 + 9 + 20) / 4 : les notes soumises de la séquence 2 ne comptent pas.
    assert data["school_average"] == 14.0
    assert data["evolution"] == [
        {
            "sequence_id": str(scene.sequences[0].id),
            "sequence_number": 1,
            "label": "Séq. 1",
            "average": 14.0,
            "published_classrooms_count": 2,
        }
    ]
    assert data["headcounts"][0] == {
        "classroom": str(scene.first.id),
        "classroom_name": "CP1",
        "students_count": 3,
        "girls_count": 2,
        "boys_count": 1,
        "average": 12.0,
    }
    assert [(row["level_name"], row["average"]) for row in data["level_averages"]] == [
        (scene.first.level.name, 12.0),
        (scene.second.level.name, 20.0),
    ]
    assert [(r["min"], r["max"], r["students_count"]) for r in data["average_distribution"]] == [
        (0, 10, 1),
        (10, 12, 0),
        (12, 14, 1),
        (14, 16, 1),
        (16, 20, 1),
    ]


def test_two_classrooms_of_a_level_are_pooled(direction, scene):
    type(scene.second).objects.filter(pk=scene.second.pk).update(level=scene.first.level)
    (level,) = read(direction)["level_averages"]
    assert (level["students_count"], level["average"]) == (4, 14.0)


def test_annual_average_is_ranged_once_rounded(direction, scene):
    """9,99 puis 10 donnent 9,995 : affiché 10, donc compté dans 10-12."""
    first = ReportCard.objects.get(student=scene.alone)
    ReportCard.objects.filter(pk=first.pk).update(average="9.99")
    ReportCard.objects.bulk_create(
        [
            ReportCard(
                school=first.school, student=scene.alone, classroom=scene.second,
                sequence=scene.sequences[1], average="10", class_average="10", rank=1,
                class_size=1, appreciation="", pass_threshold="10", published_at=first.published_at,
            )
        ]
    )  # fmt: skip
    counts = {row["min"]: row["students_count"] for row in read(direction)["average_distribution"]}
    assert (counts[0], counts[10]) == (1, 1)


def test_grade_progress(direction, scene, school):
    ClassroomFactory(
        school=school, academic_year=scene.year, level=scene.first.level, name="Classe vide"
    )
    data = read(direction)
    assert data["classrooms_count"] == 3
    progress = {
        row["classroom_name"]: [item["status"] for item in row["sequences"]]
        for row in data["grade_progress"]
    }
    assert progress == {"CP1": ["PUBLISHED", "SUBMITTED"], "CP2": ["PUBLISHED", "EMPTY"]}


def test_finance_matches_the_reports(direction, cashier, scene):
    installments = make_config(scene.first)
    paid, partial, gone = scene.students
    for installment in installments:
        PaymentFactory(installment=installment, student=paid, amount=installment.amount)
    PaymentFactory(installment=installments[0], student=gone, amount=20_000)
    Student.objects.filter(pk=gone.pk).update(is_active=False)
    assert pay(cashier, partial, installments[0], 50_000).status_code == 201
    PaymentFactory(installment=installments[1], student=partial, amount=9, cancelled=True)

    data = read(direction)
    tuition = data["tuition"]
    report, summary = cashier.get(RECOVERY).json(), cashier.get(SUMMARY).json()
    for key in ("total_expected", "total_collected", "total_remaining"):
        assert tuition[key] == report[key] == summary[key]
    assert tuition["recovery_rate"] == report["overall_recovery_rate"]
    assert tuition["overdue_students_count"] == summary["overdue_students_count"] == 1
    assert tuition["today_collected"] == summary["today_collected"] >= 50_000
    statuses = {row["status"]: row["students_count"] for row in tuition["statuses"]}
    assert statuses == {"PAID": 1, "OVERDUE": 1, "UNCONFIGURED": 1}
    assert sum(statuses.values()) == data["students_count"] == 3


def test_cash_flow_covers_every_month_of_the_year(direction, cashier, scene, school):
    installment = make_config(scene.first)[0]
    for month, day, amount in [(9, 30, 7_000), (10, 1, 500), (8, 31, 99)]:
        moment = datetime.datetime(2026, month, day, 12, tzinfo=datetime.UTC)
        PaymentFactory(
            installment=installment, student=scene.students[0], amount=amount, paid_at=moment
        )
    SalaryPaymentFactory(
        school=school,
        teacher=scene.maths.teacher,
        amount=80_000,
        paid_at=datetime.datetime(2026, 10, 5, tzinfo=datetime.UTC),
    )
    flow = read(direction)["cash_flow"]
    assert len(flow) == 10
    assert flow[0] == {"month": "2026-09", "tuition_collected": 7_000, "salaries_paid": 0}
    assert flow[1] == {"month": "2026-10", "tuition_collected": 500, "salaries_paid": 80_000}
    period = {"date_from": "2026-09-01", "date_to": "2027-06-30"}
    balance = cashier.get(BALANCE, period).json()
    assert sum(row["tuition_collected"] for row in flow) == balance["total_collected"]
    assert sum(row["salaries_paid"] for row in flow) == balance["total_salaries"]


def test_archived_year_stays_readable(direction, scene, school):
    old = AcademicYearFactory(
        school=school,
        label="2025-2026",
        start_date="2025-09-01",
        end_date="2026-06-30",
        is_archived=True,
    )
    room = ClassroomFactory(school=school, academic_year=old, level=scene.first.level, name="Old")
    make_student(room, gender="F")
    data = read(direction, academic_year=str(old.id))
    assert (data["academic_year_label"], data["students_count"]) == ("2025-2026", 1)
    assert (data["school_average"], data["evolution"], data["average_distribution"]) == (
        None,
        [],
        [],
    )
    assert data["cash_flow"][0]["month"] == "2025-09"
    assert {year["label"] for year in data["available_years"]} == {
        "2025-2026",
        scene.year.label,
    }
    assert read(direction)["academic_year"] == str(scene.year.id)


def test_school_without_any_year(direction):
    data = read(direction)
    assert data["academic_year"] is None
    assert (data["students_count"], data["tuition"]["total_expected"]) == (0, 0)
    assert data["headcounts"] == data["cash_flow"] == data["recent_activities"] == []


def test_unknown_and_malformed_year(direction, scene, other_school):
    foreign = AcademicYearFactory(school=other_school)
    assert direction.get(URL, {"academic_year": str(foreign.id)}).status_code == 404
    assert direction.get(URL, {"academic_year": "2026"}).status_code == 400
