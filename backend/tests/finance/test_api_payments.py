"""Encaissement, reçus et annulation."""

import datetime
import uuid

import pytest
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.academics.models import AcademicYear
from apps.core.models import AuditLog, IdempotencyRecord
from apps.finance.models import Payment, Receipt
from apps.tenants.models import SchoolSettings
from tests.academics.student_helpers import make_classroom, make_student, patch
from tests.factories import PaymentFactory, SuperAdminFactory, UserFactory

from .payment_helpers import URL, VERIFY, account, body, cancel, make_config, make_parent, pay

pytestmark = pytest.mark.django_db


@pytest.fixture
def direction(auth_client, school):
    return auth_client(UserFactory(school=school, first_name="Ada", last_name="N"))


def test_record_a_payment(cashier, school, paying):
    installments, student = paying
    response = pay(cashier, student, installments[0], 20_000, note=" Acompte ")
    assert response.status_code == 201
    data = response.json()
    assert data.pop("paid_at")
    payment = Payment.objects.get()
    classroom = installments[0].fee_config.classroom
    assert data == {
        "id": str(payment.id),
        "receipt_number": f"EDU-{timezone.localdate().year}-000001",
        "entry_type": "INCOME",
        "school": str(school.id),
        "academic_year": str(classroom.academic_year_id),
        "academic_year_label": classroom.academic_year.label,
        "student": str(student.id),
        "student_matricule": student.matricule,
        "student_name": f"{student.first_name} {student.last_name}",
        "classroom": str(classroom.id),
        "classroom_name": "CP1",
        "installment": str(installments[0].id),
        "installment_label": "Inscription",
        "amount": 20_000,
        "payment_method": "CASH",
        "note": "Acompte",
        "status": "VALID",
        "recorded_by_name": "Paul B",
        "cancelled_at": None,
        "cancelled_by_name": None,
        "cancellation_reason": None,
    }


def test_FIN_02_never_more_than_the_installment(cashier, paying):
    installments, student = paying
    assert pay(cashier, student, installments[0], 30_000).status_code == 201
    refused = pay(cashier, student, installments[0], 20_001)
    assert refused.status_code == 400
    assert "20\u00a0000\u00a0FCFA" in refused.json()["amount"][0]
    assert pay(cashier, student, installments[0], 20_000).status_code == 201
    paid = pay(cashier, student, installments[0], 1)
    assert (paid.status_code, paid.json()["code"]) == (409, "installment_already_paid")
    # Le plafond est propre à chaque élève et à chaque tranche.
    classmate = make_student(installments[0].fee_config.classroom)
    assert pay(cashier, classmate, installments[0], 50_000).status_code == 201
    assert pay(cashier, student, installments[1], 60_000).status_code == 201


@pytest.mark.parametrize("amount", [0, -5, 100.5, 100.0, "100", True, None])
def test_amount_must_be_a_positive_integer(cashier, paying, amount):
    installments, student = paying
    assert list(pay(cashier, student, installments[0], amount).json()) == ["amount"]
    assert not Payment.objects.exists()


def test_refused_payments(cashier, school, other_school, paying):
    installments, student = paying
    elsewhere = make_student(make_classroom(school, "SIL"))
    second = make_classroom(school, "CP2")
    make_config(second)
    mismatched = make_student(second)
    foreign_class = make_classroom(other_school)
    foreign = make_config(foreign_class)[0]
    SchoolSettings.objects.create(school=school, accepted_payment_methods=["CASH"])
    cases = [
        (pay(cashier, elsewhere, installments[0]), 409, "fee_config_missing"),
        (pay(cashier, mismatched, installments[0]), 400, None),
        (pay(cashier, student, foreign), 404, None),
        (pay(cashier, make_student(foreign_class), installments[0]), 404, None),
        (pay(cashier, student, installments[0], payment_method="CHECK"), 400, None),
        (pay(cashier, student, installments[0], payment_method="GOLD"), 400, None),
    ]
    for response, status, code in cases:
        assert (response.status_code, response.json().get("code")) == (status, code)
    AcademicYear.objects.for_school(school).update(is_active=False, is_archived=True)
    assert pay(cashier, student, installments[0]).json()["code"] == "year_archived"
    assert not Payment.objects.exists() and not Receipt.objects.exists()


def test_idempotency_replays_the_first_response(cashier, paying):
    installments, student = paying
    key = uuid.uuid4()
    first = pay(cashier, student, installments[0], key=key)
    again = pay(cashier, student, installments[0], key=key)
    assert (first.status_code, again.status_code) == (201, 200)
    assert again.json() == first.json()
    changed = pay(cashier, student, installments[0], 9_999, key=key)
    assert (changed.status_code, changed.json()["code"]) == (409, "idempotency_key_reused")
    assert Payment.objects.count() == 1
    assert AuditLog.objects.filter(action="record_payment").count() == 1


def test_a_refused_payment_can_be_corrected_with_the_same_key(cashier, paying):
    installments, student = paying
    key = uuid.uuid4()
    assert pay(cashier, student, installments[0], 50_001, key=key).status_code == 400
    assert pay(cashier, student, installments[0], 50_000, key=key).status_code == 201


def test_an_old_key_never_pays_twice(cashier, paying):
    installments, student = paying
    key = uuid.uuid4()
    pay(cashier, student, installments[0], key=key)
    IdempotencyRecord.objects.update(expires_at=timezone.now())
    late = pay(cashier, student, installments[0], key=key)
    assert (late.status_code, late.json()["code"]) == (409, "idempotency_key_reused")
    assert Payment.objects.count() == 1


@pytest.mark.parametrize("headers", [{}, {"Idempotency-Key": " "}, {"Idempotency-Key": "abc"}])
def test_idempotency_key_is_mandatory(cashier, paying, headers):
    installments, student = paying
    response = cashier.post(URL, body(student, installments[0]), format="json", headers=headers)
    assert response.status_code == 400 and "Idempotency-Key" in response.json()["detail"]


def test_FIN_01_receipt_numbers_are_never_reused(direction, other_school, paying):
    installments, student = paying
    year = timezone.localdate().year
    first = pay(direction, student, installments[0]).json()
    pay(direction, student, installments[0], 99_999)  # refusé : ne consomme pas de numéro
    assert cancel(direction, first["id"]).status_code == 200
    second = pay(direction, student, installments[0]).json()
    numbers = [first["receipt_number"], second["receipt_number"]]
    assert numbers == [f"EDU-{year}-000001", f"EDU-{year}-000002"]
    # Chaque école et chaque année ont leur propre suite.
    assert PaymentFactory(installment=make_config(make_classroom(other_school))[0]).receipt.number
    assert Receipt.objects.filter(number=numbers[0]).count() == 2
    old = PaymentFactory(
        installment=installments[1],
        student=student,
        # 31 décembre à 23 h 30 UTC : déjà le 1er janvier à Douala.
        paid_at=datetime.datetime(2024, 12, 31, 23, 30, tzinfo=datetime.UTC),
    )
    assert old.receipt.number == "EDU-2025-000001"


def test_cancellation(direction, paying):
    installments, student = paying
    payment = pay(direction, student, installments[0], 50_000).json()
    for reason in ("", "    ", "abcd", "x" * 501):
        assert cancel(direction, payment["id"], reason).status_code == 400
    done = cancel(direction, payment["id"], "Mauvais élève").json()
    assert (done["status"], done["cancelled_by_name"]) == ("CANCELLED", "Ada N")
    assert done["cancellation_reason"] == "Mauvais élève" and done["cancelled_at"]
    assert done["receipt_number"] == payment["receipt_number"]
    again = cancel(direction, payment["id"])
    assert (again.status_code, again.json()["code"]) == (409, "payment_already_cancelled")
    shown = account(direction, student).json()
    assert (shown["total_paid"], shown["payments"][0]["status"]) == (0, "CANCELLED")
    assert pay(direction, student, installments[0], 50_000).status_code == 201


def test_cancellation_in_an_archived_year(direction, school, paying):
    payment = PaymentFactory(installment=paying[0][0], student=paying[1])
    AcademicYear.objects.update(is_active=False, is_archived=True)
    assert cancel(direction, payment.id).json()["code"] == "year_archived"


def test_SEC_02_operations_are_audited(auth_client, school, paying):
    installments, student = paying
    clerk = UserFactory(school=school, role="CASHIER")
    payment = pay(auth_client(clerk), student, installments[0], 5_000).json()
    director = UserFactory(school=school)
    cancel(auth_client(director), payment["id"], "Motif confidentiel")
    logs = {log.action: log for log in AuditLog.objects.filter(entity_type="Payment")}
    assert {action: log.user for action, log in logs.items()} == {
        "record_payment": clerk,
        "cancel_payment": director,
    }
    for log in logs.values():
        assert log.entity_id == payment["id"]
        assert log.metadata["receipt"] == payment["receipt_number"]
        assert (log.metadata["student"], log.metadata["amount"]) == (str(student.id), 5_000)
        assert "confidentiel" not in str(log.metadata)


def test_receipt_detail(cashier, school, paying):
    SchoolSettings.objects.create(school=school, address="Rue 1", receipt_footer="Merci")
    payment = PaymentFactory(installment=paying[0][0], student=paying[1], amount=20_000)
    data = cashier.get(f"{URL}{payment.id}/").json()
    assert data["amount_in_words"] == "vingt mille francs CFA"
    assert (data["school_name"], data["school_address"]) == (school.name, "Rue 1")
    assert (data["receipt_footer"], data["school_phone"]) == ("Merci", "")
    assert data["integrity_code"] == payment.receipt.integrity_code


def test_verify_a_receipt(cashier, auth_client, other_school, paying):
    payment = PaymentFactory(installment=paying[0][0], student=paying[1], amount=20_000)
    number, code = payment.receipt.number, payment.receipt.integrity_code

    def verify(client, number, code):
        return client.get(VERIFY, {"number": number, "code": code}).json()

    good = verify(cashier, number.lower(), code.lower().replace("-", " "))
    assert good["valid"] is True and good["payment"]["amount"] == 20_000
    wrong = "A" * 16 if not code.startswith("AAAA") else "B" * 16
    nothing = {"valid": False, "payment": None}
    assert verify(cashier, number, wrong) == nothing
    assert verify(cashier, "EDU-2020-000009", code) == nothing
    assert verify(cashier, number, "é") == nothing
    assert cashier.get(VERIFY, {"number": number}).status_code == 400
    # Montant retouché directement en base : le code ne correspond plus.
    Payment.objects.update(amount=2_000)
    assert verify(cashier, number, code) == nothing
    Payment.objects.update(amount=20_000)
    assert verify(cashier, number, code)["valid"] is True
    outsider = auth_client(UserFactory(school=other_school, role="CASHIER"))
    assert verify(outsider, number, code) == nothing


def test_payments_are_never_deleted(direction, paying):
    payment = PaymentFactory(installment=paying[0][0], student=paying[1])
    assert direction.delete(f"{URL}{payment.id}/").status_code == 405
    for item in (payment, payment.receipt):
        with pytest.raises(ValidationError):
            item.delete()


def test_student_with_payments(direction, school, paying):
    installments, student = paying
    payment = PaymentFactory(installment=installments[0], student=student)
    other = make_classroom(school, "CP2")
    refused = patch(direction, student, classroom=str(other.id))
    assert (refused.status_code, refused.json()["code"]) == (409, "student_has_payments")
    deleted = direction.delete(f"/api/students/{student.id}/")
    assert deleted.json()["code"] == "student_has_dependencies"
    cancel(direction, payment.id)
    assert patch(direction, student, classroom=str(other.id)).status_code == 200


@pytest.mark.parametrize(
    ("role", "read", "create", "cancelled", "school_wide"),
    [
        ("SCHOOL_ADMIN", 200, 201, 200, 200),
        ("CASHIER", 200, 201, 403, 200),
        ("PARENT", 200, 403, 403, 403),
        ("TEACHER", 403, 403, 403, 403),
    ],
)
def test_access_by_role(auth_client, school, paying, role, read, create, cancelled, school_wide):
    installments, student = paying
    payment = PaymentFactory(installment=installments[0], student=student)
    user = make_parent(student) if role == "PARENT" else UserFactory(school=school, role=role)
    client = auth_client(user)
    receipt = {"number": payment.receipt.number, "code": payment.receipt.integrity_code}
    for response in (
        client.get(URL),
        client.get(f"{URL}{payment.id}/"),
        client.get(VERIFY, receipt),
        account(client, student),
    ):
        assert response.status_code == read
    assert pay(client, student, installments[1]).status_code == create
    assert cancel(client, payment.id).status_code == cancelled
    assert client.get(f"{URL}summary/").status_code == school_wide
    assert client.get(f"{URL}students/").status_code == school_wide


def test_cashier_has_no_access_to_students_or_classes(cashier, paying):
    for url in ("/api/students/", "/api/academics/classrooms/"):
        assert cashier.get(url).status_code == 403


def test_anonymous_and_super_admin(api_client, auth_client, school, paying):
    assert api_client.get(URL).status_code == 401
    installments, student = paying
    client = auth_client(SuperAdminFactory())
    assert client.get(URL).status_code == 400
    headers = {"X-School-Id": str(school.id), "Idempotency-Key": str(uuid.uuid4())}
    created = client.post(URL, body(student, installments[0]), format="json", headers=headers)
    assert created.status_code == 201


def test_parent_sees_only_their_children(auth_client, school, paying):
    installments, student = paying
    classmate = make_student(installments[0].fee_config.classroom)
    mine = PaymentFactory(installment=installments[0], student=student)
    other = PaymentFactory(installment=installments[0], student=classmate)
    client = auth_client(make_parent(student))
    assert [p["id"] for p in client.get(URL).json()["results"]] == [str(mine.id)]
    assert client.get(URL, {"student": student.id}).json()["count"] == 1
    assert client.get(URL, {"student": classmate.id}).status_code == 404
    assert client.get(URL, {"student": "x"}).status_code == 400
    assert client.get(f"{URL}{other.id}/").status_code == 404
    assert account(client, classmate).status_code == 404
    receipt = {"number": other.receipt.number, "code": other.receipt.integrity_code}
    assert client.get(VERIFY, receipt).json()["valid"] is False


def test_SEC_01_other_school(direction, other_school, paying):
    foreign_class = make_classroom(other_school)
    foreign = PaymentFactory(
        installment=make_config(foreign_class)[0], student=make_student(foreign_class)
    )
    assert direction.get(URL).json()["count"] == 0
    assert direction.get(f"{URL}{foreign.id}/").status_code == 404
    assert cancel(direction, foreign.id).status_code == 404
    assert account(direction, foreign.student).status_code == 404
    for path in ("summary", "students"):
        for params in (
            {"academic_year": foreign_class.academic_year_id},
            {"classroom": foreign_class.id},
        ):
            assert direction.get(f"{URL}{path}/", params).status_code == 404


def test_forged_fields_are_ignored(cashier, school, other_school, paying):
    installments, student = paying
    forged = {
        "school": str(other_school.id),
        "status": "CANCELLED",
        "receipt_number": "EDU-1999-000001",
        "paid_at": "1999-01-01T00:00:00Z",
        "cashier": str(UserFactory(school=school).id),
    }
    data = pay(cashier, student, installments[0], **forged).json()
    payment = Payment.objects.get()
    assert (payment.school, payment.status) == (school, "VALID")
    assert payment.cashier.role == "CASHIER" and payment.paid_at.year > 2000
    assert data["receipt_number"].startswith("EDU-20")


def test_database_refuses_invalid_rows(paying):
    payment = PaymentFactory(installment=paying[0][0], student=paying[1])
    for wrong in ({"amount": 0}, {"status": "CANCELLED"}, {"cancel_reason": "x"}):
        with pytest.raises(IntegrityError), transaction.atomic():
            Payment.objects.filter(pk=payment.pk).update(**wrong)
