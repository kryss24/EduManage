"""Paiement, annulation et confidentialité des salaires."""

import datetime
import uuid

import pytest
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction

from apps.academics.models import Teacher
from apps.core.models import AuditLog, IdempotencyRecord
from apps.finance.models import SalaryPayment
from tests.communications.post_helpers import give
from tests.factories import SalaryPaymentFactory, SuperAdminFactory, TeacherFactory, UserFactory

from .salary_helpers import MINE, TEACHERS, URL, cancel_salary, pay_salary

pytestmark = [pytest.mark.django_db, pytest.mark.usefixtures("december")]


def test_pay_a_salary(cashier, school, teacher):
    response = pay_salary(cashier, teacher, note=" Prime ")
    assert response.status_code == 201
    payment = SalaryPayment.objects.get()
    assert payment.month == datetime.date(2026, 12, 1)
    assert response.json() == {
        "id": str(payment.id),
        "reference": "SAL-2026-000001",
        "school": str(school.id),
        "teacher": str(teacher.id),
        "teacher_name": "Carine Fotso",
        "month": "2026-12",
        "amount": 150_000,  # montant absent : le salaire mensuel
        "payment_method": "BANK_TRANSFER",
        "note": "Prime",
        "status": "VALID",
        "paid_at": "2026-12-01T11:00:00+01:00",
        "recorded_by_name": "Paul B",
        "cancelled_at": None,
        "cancelled_by_name": None,
        "cancellation_reason": None,
        "lines": [],
    }


def test_one_valid_salary_per_month(direction, teacher):
    first = pay_salary(direction, teacher).json()
    again = pay_salary(direction, teacher)
    assert (again.status_code, again.json()["code"]) == (409, "salary_already_paid")
    assert "décembre 2026" in again.json()["detail"]
    assert pay_salary(direction, teacher, "2026-11").status_code == 201
    cancelled = cancel_salary(direction, first["id"], "Mauvais mois").json()
    assert (cancelled["status"], cancelled["cancelled_by_name"]) == ("CANCELLED", "Ada N")
    assert cancelled["cancellation_reason"] == "Mauvais mois" and cancelled["cancelled_at"]
    second = pay_salary(direction, teacher)
    assert second.status_code == 201
    assert second.json()["reference"] == "SAL-2026-000003"  # un numéro ne resert jamais
    twice = cancel_salary(direction, first["id"])
    assert (twice.status_code, twice.json()["code"]) == (409, "payment_already_cancelled")
    assert cancel_salary(direction, second.json()["id"], "abcd").status_code == 400


def test_idempotency(cashier, teacher):
    key = uuid.uuid4()
    first = pay_salary(cashier, teacher, key=key)
    replay = pay_salary(cashier, teacher, key=key)
    assert (first.status_code, replay.status_code) == (201, 200)
    assert replay.json() == first.json()
    changed = pay_salary(cashier, teacher, key=key, amount=1_000)
    assert changed.json()["code"] == "idempotency_key_reused"
    IdempotencyRecord.objects.all().delete()  # réponse expirée : la clé reste usée
    late = pay_salary(cashier, teacher, "2026-11", key=key)
    assert late.json()["code"] == "idempotency_key_reused"
    assert SalaryPayment.objects.count() == 1
    assert cashier.post(URL, {}, format="json").status_code == 400


@pytest.mark.parametrize(
    ("fields", "field"),
    [
        ({"amount": 0}, "amount"),
        ({"amount": -1}, "amount"),
        ({"amount": 1500.5}, "amount"),
        ({"amount": "150000"}, "amount"),
        ({"amount": 300_001}, "amount"),
        ({"month": "2026-13"}, "month"),
        ({"month": "2026-1"}, "month"),
        ({"month": "2026-12-01"}, "month"),
        ({"month": 202612}, "month"),
        ({"month": "2025-11"}, "month"),
        ({"month": "2027-02"}, "month"),
        ({"payment_method": "GOLD"}, "payment_method"),
        ({"note": "x" * 501}, "note"),
    ],
)
def test_refused_values(cashier, teacher, fields, field):
    response = pay_salary(cashier, teacher, **fields)
    assert (response.status_code, list(response.json())) == (400, [field])
    assert not SalaryPayment.objects.exists()


def test_plausible_amounts(cashier, school, teacher):
    assert pay_salary(cashier, teacher, amount=300_000).status_code == 201  # 13e mois
    unknown = TeacherFactory(school=school, monthly_salary=None)
    assert "précisez" in pay_salary(cashier, unknown).json()["amount"][0]
    assert pay_salary(cashier, unknown, amount=2_000_001).status_code == 400
    assert pay_salary(cashier, unknown, amount=90_000).status_code == 201


def test_inactive_or_foreign_teacher(cashier, other_school, teacher):
    foreign = TeacherFactory(school=other_school, monthly_salary=100_000)
    assert pay_salary(cashier, foreign).status_code == 404
    Teacher.objects.filter(pk=teacher.pk).update(is_active=False)
    assert list(pay_salary(cashier, teacher).json()) == ["teacher"]


def test_forged_fields_are_ignored(cashier, other_school, teacher):
    forged = {
        "school": str(other_school.id),
        "status": "CANCELLED",
        "reference": "SAL-1999-000001",
        "paid_at": "1999-01-01T00:00:00Z",
        "paid_by": str(UserFactory().id),
    }
    data = pay_salary(cashier, teacher, **forged).json()
    assert data["status"] == "VALID" and data["reference"] == "SAL-2026-000001"
    payment = SalaryPayment.objects.get()
    assert payment.school == teacher.school and payment.paid_by.role == "CASHIER"


def test_teachers_of_the_month(cashier, school, other_school, teacher):
    late = TeacherFactory(school=school, last_name="Zambo", monthly_salary=100_000)
    TeacherFactory(school=school, is_active=False, monthly_salary=70_000)
    gone = TeacherFactory(school=school, last_name="Abena", monthly_salary=80_000)
    TeacherFactory(school=other_school, monthly_salary=999_000)
    SalaryPaymentFactory(teacher=teacher, amount=140_000)
    SalaryPaymentFactory(teacher=late, cancelled=True)
    SalaryPaymentFactory(teacher=gone, amount=80_000)
    Teacher.objects.filter(pk=gone.pk).update(is_active=False)
    data = cashier.get(TEACHERS).json()
    assert [(r["last_name"], r["month_status"]) for r in data["results"]] == [
        ("Abena", "PAID"),
        ("Fotso", "PAID"),
        ("Zambo", "UNPAID"),
    ]
    paid = data["results"][1]
    assert (paid["monthly_salary"], paid["latest_payment"]["amount"]) == (150_000, 140_000)
    assert data["results"][2]["latest_payment"] is None
    totals = {"month": "2026-12", "total_monthly_payroll": 250_000, "paid_count": 2}
    totals |= {"unpaid_count": 1, "paid_total_for_month": 220_000}
    assert totals.items() <= data.items()

    def names(**params):
        response = cashier.get(TEACHERS, params).json()
        assert response["paid_total_for_month"] in (0, 220_000)
        return [row["last_name"] for row in response["results"]]

    assert names(status="UNPAID") == ["Zambo"]
    assert names(search="fotso carine") == names(search="CARINE@") == ["Fotso"]
    assert names(search="' OR 1=1 --") == []
    assert names(month="2026-11") == ["Fotso", "Zambo"]
    for wrong in ({"month": "x"}, {"status": "X"}):
        assert cashier.get(TEACHERS, wrong).status_code == 400


def test_default_month_follows_the_school_clock(cashier, december):
    december["now"] = datetime.datetime(2026, 12, 31, 23, 30, tzinfo=datetime.UTC)
    assert cashier.get(TEACHERS).json()["month"] == "2027-01"  # déjà janvier à Douala


def test_history(cashier, school, teacher):
    SalaryPaymentFactory(teacher=teacher)
    SalaryPaymentFactory(teacher=teacher, month=datetime.date(2026, 11, 1), cancelled=True)
    SalaryPaymentFactory(teacher__school=school)

    def count(**params):
        return cashier.get(URL, params).json()["count"]

    assert count() == 3
    assert count(teacher=teacher.id) == 2
    assert count(teacher=teacher.id, month="2026-11") == count(status="CANCELLED") == 1
    assert count(teacher=uuid.uuid4()) == 0
    for wrong in ({"teacher": "x"}, {"month": "2026"}, {"status": "PAID"}):
        assert cashier.get(URL, wrong).status_code == 400


def test_a_teacher_sees_only_their_own_salaries(auth_client, school, teacher):
    mine = SalaryPaymentFactory(teacher=teacher, note="Avance déduite")
    SalaryPaymentFactory(teacher__school=school, amount=999)
    client = auth_client(teacher.user)
    data = client.get(MINE, {"teacher": "autre", "teacher__user": "x"}).json()
    assert data["results"] == [
        {
            "id": str(mine.id),
            "reference": mine.reference,
            "month": "2026-12",
            "amount": 150_000,
            "payment_method": "BANK_TRANSFER",
            "status": "VALID",
            "paid_at": "2026-12-01T11:00:00+01:00",
            "cancellation_reason": None,
            "lines": [],
        }
    ]
    assert data["monthly_salary"] == 150_000
    assert client.post(MINE, {}).status_code == 405
    without_profile = auth_client(UserFactory(school=school, role="TEACHER"))
    assert without_profile.get(MINE).json()["count"] == 0


@pytest.mark.parametrize(
    ("role", "read", "pay", "cancelled", "own"),
    [
        ("SCHOOL_ADMIN", 200, 201, 200, 403),
        ("CASHIER", 200, 201, 403, 403),
        ("TEACHER", 403, 403, 403, 200),
        ("PARENT", 403, 403, 403, 403),
    ],
)
def test_access_by_role(auth_client, school, teacher, role, read, pay, cancelled, own):
    payment = SalaryPaymentFactory(teacher=teacher, month=datetime.date(2026, 11, 1))
    client = auth_client(UserFactory(school=school, role=role))
    assert client.get(TEACHERS).status_code == read
    assert client.get(URL).status_code == read
    assert pay_salary(client, teacher).status_code == pay
    assert cancel_salary(client, payment.id).status_code == cancelled
    assert client.get(MINE).status_code == own


def test_anonymous_and_super_admin(api_client, auth_client, school, teacher):
    for url in (TEACHERS, URL, MINE):
        assert api_client.get(url).status_code == 401
    client = auth_client(SuperAdminFactory())
    assert client.get(TEACHERS).status_code == 400
    shown = client.get(TEACHERS, headers={"X-School-Id": str(school.id)}).json()
    assert shown["count"] == 1


def test_SEC_01_other_school(direction, other_school):
    foreign = SalaryPaymentFactory(teacher__school=other_school)
    assert direction.get(URL).json()["count"] == direction.get(TEACHERS).json()["count"] == 0
    assert cancel_salary(direction, foreign.id).status_code == 404


def test_SEC_02_audit_without_the_amount(auth_client, school, teacher):
    clerk = UserFactory(school=school, role="CASHIER")
    payment = pay_salary(auth_client(clerk), teacher).json()
    director = UserFactory(school=school)
    cancel_salary(auth_client(director), payment["id"], "Motif confidentiel")
    logs = {log.action: log for log in AuditLog.objects.filter(entity_type="SalaryPayment")}
    assert {action: log.user for action, log in logs.items()} == {
        "record_salary": clerk,
        "cancel_salary": director,
    }
    for log in logs.values():
        assert log.entity_id == payment["id"]
        assert log.metadata == {
            "reference": "SAL-2026-000001",
            "teacher": str(teacher.id),
            "month": "2026-12",
        }


def test_salaries_are_never_deleted(direction, teacher):
    payment = SalaryPaymentFactory(teacher=teacher)
    assert direction.delete(f"{URL}{payment.id}/cancel/").status_code == 405
    with pytest.raises(ValidationError):
        payment.delete()
    refused = direction.delete(f"/api/teachers/{teacher.id}/")
    assert refused.json()["code"] == "teacher_has_dependencies"


def test_database_refuses_invalid_rows(teacher):
    payment = SalaryPaymentFactory(teacher=teacher)
    SalaryPaymentFactory(teacher=teacher, cancelled=True)
    rows = SalaryPayment.objects.filter(pk=payment.pk)
    for wrong in ({"amount": 0}, {"month": "2026-12-02"}, {"status": "CANCELLED"}):
        with pytest.raises(IntegrityError), transaction.atomic():
            rows.update(**wrong)
    with pytest.raises(IntegrityError), transaction.atomic():
        SalaryPayment.objects.update(
            status="VALID", cancelled_at=None, cancelled_by=None, cancel_reason=""
        )


def test_reads_do_not_grow_queries(cashier, school, django_assert_max_num_queries):
    for _ in range(12):
        SalaryPaymentFactory(teacher__school=school)
    for url, limit in ((TEACHERS, 9), (URL, 5)):
        with django_assert_max_num_queries(limit):
            assert cashier.get(url).json()["count"] == 12


def test_a_cashier_who_teaches_cannot_pay_themselves(auth_client, school, teacher):
    give(teacher.user, school, "CASHIER")
    client = auth_client(teacher.user)
    client.credentials(**client._credentials, HTTP_X_SPACE="CASHIER")
    refused = pay_salary(client, teacher)
    assert (refused.status_code, refused.json()["code"]) == (403, "own_salary")
    colleague = TeacherFactory(school=school, monthly_salary=100_000)
    assert pay_salary(client, colleague).status_code == 201
    assert SalaryPayment.objects.count() == 1
