"""Recouvrement, impayés et solde."""

import datetime

import pytest

from apps.academics.models import Guardian
from apps.tenants.models import SchoolSettings
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import (
    AcademicYearFactory,
    GuardianFactory,
    PaymentFactory,
    SalaryPaymentFactory,
    StudentGuardianFactory,
    SuperAdminFactory,
    TeacherFactory,
    UserFactory,
)

from .payment_helpers import SUMMARY, make_config, make_paying_class, pay
from .salary_helpers import BALANCE, LEDGER_CSV, RECOVERY, UNPAID, UNPAID_CSV, read_csv

pytestmark = [pytest.mark.django_db, pytest.mark.usefixtures("december")]


def at(*parts):
    return datetime.datetime(*parts, tzinfo=datetime.UTC)


@pytest.fixture
def scene(school):
    """CP1 : un élève soldé, un partiel en retard, un parti. CP2 : rien payé."""
    installments, (paid, partial, gone) = make_paying_class(school, "CP1", students=3)
    for installment in installments:
        PaymentFactory(installment=installment, student=paid, amount=installment.amount)
    PaymentFactory(installment=installments[0], student=partial, amount=50_000)
    PaymentFactory(installment=installments[1], student=partial, amount=10_000)
    PaymentFactory(installment=installments[1], student=partial, amount=9, cancelled=True)
    PaymentFactory(installment=installments[0], student=gone, amount=20_000)
    type(gone).objects.filter(pk=gone.pk).update(is_active=False)
    _, (debtor,) = make_paying_class(school, "CP2")
    make_student(make_classroom(school, "SIL"))
    return {"installments": installments, "paid": paid, "partial": partial, "debtor": debtor}


def set_phone(student, phone):
    """Téléphone du tuteur que `make_student` a créé."""
    Guardian.objects.filter(student_guardians__student=student).update(phone=phone)


def test_recovery_by_classroom(cashier, scene):
    data = cashier.get(RECOVERY).json()
    first = data["classrooms"][0]
    assert first == {
        "classroom": str(scene["installments"][0].fee_config.classroom_id),
        "classroom_name": "CP1",
        "level_name": first["level_name"],
        "students_count": 2,
        "configured": True,
        "total_expected": 320_000,
        "total_collected": 230_000,
        "total_remaining": 90_000,
        "recovery_rate": 71.9,
        "overdue_amount": 50_000,
        "overdue_students_count": 1,
    }
    rows = {row["classroom_name"]: row for row in data["classrooms"]}
    assert (rows["CP2"]["total_expected"], rows["CP2"]["recovery_rate"]) == (150_000, 0)
    assert (rows["SIL"]["configured"], rows["SIL"]["students_count"]) == (False, 1)
    assert (data["total_expected"], data["total_collected"]) == (470_000, 230_000)
    assert (data["overall_recovery_rate"], data["reference_date"]) == (48.9, "2026-12-01")


def test_recovery_matches_the_payment_summary(cashier, scene):
    report = cashier.get(RECOVERY).json()
    rows = [(row, {"classroom": row["classroom"]}, "recovery_rate") for row in report["classrooms"]]
    for shown, params, rate in [(report, {}, "overall_recovery_rate"), *rows]:
        summary = cashier.get(SUMMARY, params).json()
        for key in ("total_expected", "total_collected", "total_remaining"):
            assert shown[key] == summary[key]
        assert shown[rate] == summary["collection_rate"]


def test_unpaid_list(cashier, december, scene):
    student = scene["partial"]
    set_phone(student, "+237699000001")
    scene["debtor"].student_guardians.all().delete()
    december["now"] = at(2026, 12, 1, 11)  # le premier tuteur enregistré est celui à appeler
    StudentGuardianFactory(student=student, guardian=GuardianFactory(school=student.school))
    data = cashier.get(UNPAID).json()
    assert [row["student"] for row in data["results"]] == [
        str(scene["debtor"].id),
        str(student.id),
    ]
    assert data["results"][1] == {
        "student": str(student.id),
        "matricule": student.matricule,
        "student_name": f"{student.last_name} {student.first_name}",
        "classroom": str(scene["installments"][0].fee_config.classroom_id),
        "classroom_name": "CP1",
        "guardian_phone": "+237699000001",
        "total_due": 150_000,
        "total_paid": 60_000,
        "total_remaining": 90_000,
        "overdue_amount": 50_000,
        "overdue_installments_count": 1,
        "oldest_due_date": "2026-11-15",
        "days_overdue": 16,
        "overall_status": "OVERDUE",
    }
    assert data["results"][0]["guardian_phone"] is None
    assert data["available_installment_labels"] == ["Inscription", "Tranche 1", "Tranche 2"]
    assert data["summary"] == {
        "students_count": 2,
        "total_remaining": 240_000,
        "total_overdue": 160_000,
    }


def test_unpaid_filters(cashier, scene):
    everyone = {"CP1", "CP2"}

    def classes(**params):
        response = cashier.get(UNPAID, params)
        assert response.status_code == 200
        return {row["classroom_name"] for row in response.json()["results"]}

    assert classes(classroom=scene["installments"][0].fee_config.classroom_id) == {"CP1"}
    assert classes(installment_label="Inscription") == {"CP2"}
    assert classes(installment_label="Tranche 2") == everyone  # due, pas encore échue
    assert classes(installment_label="Tranche 2", overdue_only="true") == set()
    assert classes(overdue_only="true") == everyone
    assert classes(min_days_overdue=16) == everyone
    assert classes(min_days_overdue=17) == {"CP2"}  # inscription : 77 jours
    assert classes(min_days_overdue=78) == set()
    assert classes(search=scene["partial"].matricule) == {"CP1"}
    assert classes(search="' OR 1=1 --") == set()
    ordered = cashier.get(UNPAID, {"ordering": "total_remaining", "page_size": 1}).json()
    assert ordered["results"][0]["classroom_name"] == "CP1" and ordered["count"] == 2
    for ordering in ("student_name", "-classroom_name", "overdue_amount", "days_overdue"):
        assert classes(ordering=ordering) == everyone
    wrongs = [{"ordering": "guardian__phone"}, {"min_days_overdue": -1}, {"overdue_only": "x"}]
    for wrong in wrongs:
        assert cashier.get(UNPAID, wrong).status_code == 400


def test_overdue_starts_at_local_midnight(cashier, december, scene):
    def late():
        params = {"installment_label": "Tranche 1", "overdue_only": "true"}
        return cashier.get(UNPAID, params).json()["count"]

    december["now"] = at(2026, 11, 15, 22, 59, 59)  # 23 h 59 à Douala
    assert late() == 0
    december["now"] = at(2026, 11, 15, 23)  # minuit à Douala, encore le 15 en UTC
    assert late() == 2
    SchoolSettings.objects.create(school=scene["paid"].school, overdue_grace_days=1)
    assert late() == 0


def test_unpaid_csv(cashier, scene):
    student = scene["partial"]
    type(student).objects.filter(pk=student.pk).update(last_name='=HYPERLINK("http://x")')
    set_phone(student, "+237699000001")
    response = cashier.get(UNPAID_CSV, headers={"Accept": "text/csv"})
    assert response["Content-Type"] == "text/csv; charset=utf-8"
    label = student.enrollments.get().academic_year.label
    assert response["Content-Disposition"] == f'attachment; filename="impayes-{label}.csv"'
    assert response["Cache-Control"] == "private, no-store"
    header, first, second = read_csv(response)
    assert header[:4] == ["Matricule", "Élève", "Classe", "Téléphone tuteur"]
    assert first[1] == f'\'=HYPERLINK("http://x") {student.first_name}'
    assert first[2:] == [
        *["CP1", "'+237699000001", "150000", "60000", "90000", "50000"],
        *["2026-11-15", "16", "En retard"],
    ]
    assert second[2] == "CP2"
    only = read_csv(
        cashier.get(UNPAID_CSV, {"classroom": scene["debtor"].enrollments.get().classroom_id})
    )
    assert [row[2] for row in only[1:]] == ["CP2"]


def test_balance(cashier, school, scene):
    teacher = TeacherFactory(school=school, monthly_salary=150_000)
    PaymentFactory(
        installment=scene["installments"][2],
        student=scene["partial"],
        amount=5_000,
        paid_at=at(2026, 11, 30, 23, 30),  # déjà le 1er décembre à Douala
    )
    PaymentFactory(
        installment=scene["installments"][2],
        student=scene["partial"],
        amount=7_000,
        paid_at=at(2026, 10, 5),
    )
    SalaryPaymentFactory(teacher=teacher, amount=250_000)
    SalaryPaymentFactory(teacher=teacher, amount=1, cancelled=True)
    october = datetime.date(2026, 10, 1)
    SalaryPaymentFactory(teacher=teacher, amount=100, month=october, paid_at=at(2026, 10, 30))
    data = cashier.get(BALANCE).json()
    assert data == {
        "date_from": "2026-12-01",
        "date_to": "2026-12-01",
        "monthly_payroll": 150_000,
        "total_collected": 235_000,
        "total_salaries": 250_000,
        "balance": -15_000,
        "payments_count": 7,
        "salaries_count": 1,
        "months": [
            {"month": "2026-12", "collected": 235_000, "salaries": 250_000, "balance": -15_000}
        ],
    }
    wide = cashier.get(BALANCE, {"date_from": "2026-10-05", "date_to": "2026-12-01"}).json()
    assert [(m["month"], m["balance"]) for m in wide["months"]] == [
        ("2026-10", 6_900),
        ("2026-11", 0),
        ("2026-12", -15_000),
    ]
    assert wide["balance"] == sum(month["balance"] for month in wide["months"])
    # Le solde du mois est celui que donne la synthèse des paiements.
    summary = cashier.get(SUMMARY).json()
    assert (summary["month_collected"], summary["month_expenses"]) == (235_000, 250_000)


@pytest.mark.parametrize(
    "period",
    [
        {"date_from": "2026-12-02", "date_to": "2026-12-01"},
        {"date_from": "2020-01-01", "date_to": "2026-12-01"},
        {"date_from": "x"},
    ],
)
def test_wrong_periods(cashier, period):
    assert cashier.get(BALANCE, period).status_code == 400


def test_open_ended_periods(cashier):
    def period(**params):
        data = cashier.get(BALANCE, params).json()
        return data["date_from"], data["date_to"]

    assert period(date_from="2026-10-15") == ("2026-10-15", "2026-12-01")
    assert period(date_from="2027-01-05") == ("2027-01-05", "2027-01-05")
    assert period(date_to="2026-10-15") == ("2026-10-01", "2026-10-15")


def test_school_without_year(cashier):
    recovery = cashier.get(RECOVERY).json()
    assert (recovery["academic_year"], recovery["classrooms"]) == (None, [])
    assert cashier.get(UNPAID).json()["count"] == 0
    assert len(read_csv(cashier.get(UNPAID_CSV))) == 1


@pytest.mark.parametrize(
    ("role", "status"),
    [("SCHOOL_ADMIN", 200), ("CASHIER", 200), ("TEACHER", 403), ("PARENT", 403)],
)
def test_access_by_role(auth_client, school, role, status):
    client = auth_client(UserFactory(school=school, role=role))
    for url in (RECOVERY, UNPAID, UNPAID_CSV, BALANCE, LEDGER_CSV):
        assert client.get(url).status_code == status


def test_anonymous_and_super_admin(api_client, auth_client, school):
    assert api_client.get(RECOVERY).status_code == 401
    client = auth_client(SuperAdminFactory())
    assert client.get(BALANCE).status_code == 400
    assert client.get(BALANCE, headers={"X-School-Id": str(school.id)}).status_code == 200


def test_SEC_01_other_school(cashier, other_school):
    installments, (student,) = make_paying_class(other_school)
    PaymentFactory(installment=installments[0], student=student)
    SalaryPaymentFactory(teacher__school=other_school)
    assert cashier.get(UNPAID).json()["count"] == 0
    assert len(read_csv(cashier.get(LEDGER_CSV))) == 1
    balance = cashier.get(BALANCE).json()
    assert (balance["total_collected"], balance["total_salaries"]) == (0, 0)
    year = {"academic_year": student.enrollments.get().academic_year_id}
    classroom = {"classroom": installments[0].fee_config.classroom_id}
    for url, params in ((RECOVERY, year), (UNPAID, year), (UNPAID, classroom), (UNPAID_CSV, year)):
        refused = cashier.get(url, params, headers={"Accept": "text/csv, application/json"})
        assert (refused.status_code, refused["Content-Type"]) == (404, "application/json")


def test_another_year(cashier, school, scene):
    past = AcademicYearFactory(school=school, start_date="2025-09-01", end_date="2026-06-30")
    classroom = make_classroom(school, "Ancienne", year=past)
    make_config(classroom)
    make_student(classroom)
    recovery = cashier.get(RECOVERY, {"academic_year": past.id}).json()
    assert [row["classroom_name"] for row in recovery["classrooms"]] == ["Ancienne"]
    assert cashier.get(UNPAID, {"academic_year": past.id}).json()["count"] == 1


def test_reads_do_not_grow_queries(cashier, school, django_assert_max_num_queries):
    for number in range(6):
        make_paying_class(school, f"C{number}", students=3)
    for url, limit in ((RECOVERY, 12), (UNPAID, 12), (BALANCE, 5)):
        with django_assert_max_num_queries(limit):
            assert cashier.get(url).status_code == 200


def test_an_installment_paid_in_several_times(cashier, school):
    """Chaque versement réduit la dette, jusqu'à la solder."""
    installments, (student,) = make_paying_class(school)
    PaymentFactory(installment=installments[0], student=student, amount=50_000)
    left = []
    for amount in (10_000, 25_000, 15_000, 10_000):  # 60 000 F : la tranche 1
        assert pay(cashier, student, installments[1], amount).status_code == 201
        params = {"installment_label": "Tranche 1"}
        rows = cashier.get(UNPAID, params).json()["results"]
        left.append(rows[0]["overdue_amount"] if rows else 0)
    assert left == [50_000, 25_000, 10_000, 0]
    assert cashier.get(RECOVERY).json()["total_collected"] == 110_000
    assert pay(cashier, student, installments[1], 1).status_code == 409
