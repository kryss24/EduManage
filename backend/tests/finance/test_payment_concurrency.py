"""Requêtes vraiment simultanées, chacune dans son fil et sa connexion."""

import threading
import uuid

import pytest
from django.db import connection
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.finance.models import FeeInstallment, Payment, Receipt, SalaryPayment
from tests.academics.student_helpers import make_student
from tests.factories import SchoolFactory, TeacherFactory, UserFactory

from .fee_helpers import put
from .payment_helpers import make_paying_class, pay
from .salary_helpers import pay_salary

pytestmark = pytest.mark.django_db(transaction=True)


def run_together(*calls):
    """Lance tous les appels au même instant et renvoie leurs réponses, dans l'ordre."""
    barrier = threading.Barrier(len(calls))
    responses = [None] * len(calls)

    def run(position, call):
        try:
            barrier.wait(timeout=10)
            responses[position] = call()
        finally:
            connection.close()

    threads = [threading.Thread(target=run, args=item) for item in enumerate(calls)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=30)
    assert None not in responses
    return responses


def client_for(user):
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {AccessToken.for_user(user)}")
    return client


@pytest.fixture
def scene():
    school = SchoolFactory()
    installments, students = make_paying_class(school)
    return installments, students[0], UserFactory(school=school)


def test_FIN_02_simultaneous_payments_never_exceed_the_installment(scene):
    installments, student, user = scene
    calls = [lambda: pay(client_for(user), student, installments[0], 30_000) for _ in range(4)]
    statuses = sorted(response.status_code for response in run_together(*calls))
    assert statuses == [201, 400, 400, 400]
    assert Payment.objects.get().amount == 30_000


def test_simultaneous_replays_pay_once(scene):
    installments, student, user = scene
    key = uuid.uuid4()
    calls = [lambda: pay(client_for(user), student, installments[0], key=key) for _ in range(4)]
    responses = run_together(*calls)
    assert sorted(r.status_code for r in responses) == [200, 200, 200, 201]
    assert len({r.json()["id"] for r in responses}) == 1
    assert Payment.objects.count() == 1


def test_FIN_01_simultaneous_receipts_have_no_gap_nor_duplicate(scene):
    installments, student, user = scene
    classroom = installments[0].fee_config.classroom
    students = [student, *(make_student(classroom) for _ in range(5))]
    calls = [lambda s=s: pay(client_for(user), s, installments[0]) for s in students]
    assert {r.status_code for r in run_together(*calls)} == {201}
    numbers = sorted(int(n[-6:]) for n in Receipt.objects.values_list("number", flat=True))
    assert numbers == [1, 2, 3, 4, 5, 6]


def test_lowering_an_installment_during_a_payment(scene):
    """Une seule des deux opérations passe : jamais 50 000 F payés sur 20 000."""
    installments, student, user = scene
    items = [
        {"label": "Inscription", "amount": 20_000, "due_date": "2026-09-15"},
        {"label": "Tranche 1", "amount": 60_000, "due_date": "2026-11-15"},
        {"label": "Tranche 2", "amount": 40_000, "due_date": "2027-02-15"},
    ]
    classroom = installments[0].fee_config.classroom
    paid, lowered = run_together(
        lambda: pay(client_for(user), student, installments[0], 50_000),
        lambda: put(client_for(user), classroom, total=120_000, items=items),
    )
    assert (paid.status_code, lowered.status_code) in ((201, 409), (400, 200))
    installment = FeeInstallment.objects.get(order=1)
    assert sum(p.amount for p in installment.payments.all()) <= installment.amount


def test_simultaneous_salaries_pay_once_per_month(scene):
    user = scene[2]
    teacher = TeacherFactory(school=user.school, monthly_salary=150_000)
    month = f"{timezone.now():%Y-%m}"
    calls = [lambda: pay_salary(client_for(user), teacher, month) for _ in range(4)]
    responses = run_together(*calls)
    assert sorted(r.status_code for r in responses) == [201, 409, 409, 409]
    assert SalaryPayment.objects.get().amount == 150_000


def test_deleting_a_teacher_during_a_payment(scene):
    user = scene[2]
    teacher = TeacherFactory(school=user.school, monthly_salary=150_000)
    month = f"{timezone.now():%Y-%m}"
    paid, deleted = run_together(
        lambda: pay_salary(client_for(user), teacher, month),
        lambda: client_for(user).delete(f"/api/teachers/{teacher.id}/"),
    )
    assert (paid.status_code, deleted.status_code) in ((201, 409), (404, 204))
