"""Socle des tests des paiements."""

import datetime
import uuid

from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import (
    FeeConfigFactory,
    FeeInstallmentFactory,
    GuardianFactory,
    StudentGuardianFactory,
    UserFactory,
)

URL = "/api/payments/"
SUMMARY = "/api/payments/summary/"
STUDENTS = "/api/payments/students/"
VERIFY = "/api/payments/receipts/verify/"
TODAY = datetime.date(2026, 12, 1)
SCHEDULE = [
    ("Inscription", 50_000, datetime.date(2026, 9, 15)),
    ("Tranche 1", 60_000, datetime.date(2026, 11, 15)),
    ("Tranche 2", 40_000, datetime.date(2027, 2, 15)),
]


def make_config(classroom):
    """Pension de 150 000 F ; renvoie les trois tranches."""
    config = FeeConfigFactory(classroom=classroom, total_amount=150_000)
    return [
        FeeInstallmentFactory(
            fee_config=config, order=order, label=label, amount=amount, due_date=due
        )
        for order, (label, amount, due) in enumerate(SCHEDULE, start=1)
    ]


def make_paying_class(school, name="CP1", students=1):
    classroom = make_classroom(school, name)
    return make_config(classroom), [make_student(classroom) for _ in range(students)]


def make_parent(student):
    user = UserFactory(school=student.school, role="PARENT")
    guardian = GuardianFactory(school=student.school, user=user)
    StudentGuardianFactory(student=student, guardian=guardian)
    return user


def body(student, installment, amount=10_000, **fields):
    return {
        "student": str(student.id),
        "installment": str(installment.id),
        "amount": amount,
        "payment_method": "CASH",
        **fields,
    }


def pay(client, student, installment, amount=10_000, key=None, **fields):
    headers = {"Idempotency-Key": str(key or uuid.uuid4())}
    data = body(student, installment, amount, **fields)
    return client.post(URL, data, format="json", headers=headers)


def cancel(client, payment_id, reason="Erreur de saisie"):
    return client.post(f"{URL}{payment_id}/cancel/", {"reason": reason}, format="json")


def account(client, student, **params):
    return client.get(f"{STUDENTS}{student.id}/status/", params)
