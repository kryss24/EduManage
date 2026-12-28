"""Reçu de salaire en PDF : contenu, droits, audit."""

import uuid

import pytest

from apps.core.models import AuditLog
from apps.finance.models import SalaryPayment
from apps.finance.money import amount_in_words
from tests.factories import SalaryPaymentFactory, TeacherFactory, UserFactory

from .document_helpers import text_of

pytestmark = pytest.mark.django_db


def url(payment):
    return f"/api/teachers/me/salaries/{payment.id}/receipt.pdf"


def make_teacher(school):
    return TeacherFactory(school=school, user=UserFactory(school=school, role="TEACHER"))


@pytest.fixture
def salary(school):
    return SalaryPaymentFactory(teacher=make_teacher(school), amount=150_000, note="Avance déduite")


def test_the_teacher_downloads_their_receipt(auth_client, school, salary):
    client = auth_client(salary.teacher.user)
    response = client.get(url(salary), headers={"Accept": "application/pdf"})
    assert response.status_code == 200
    name = f"recu-{salary.reference}.pdf"
    assert response["Content-Disposition"] == f'attachment; filename="{name}"'
    text = text_of(response.content)
    for expected in (
        salary.reference,
        school.name,
        str(salary.teacher),
        "décembre 2026",
        "150 000 FCFA",
        amount_in_words(150_000),
        "PAYÉ",
    ):
        assert expected in text
    assert "Avance" not in text
    log = AuditLog.objects.get(action="download_salary_receipt")
    # Le montant d'un salaire n'entre jamais dans le journal.
    assert (log.entity_id, log.metadata) == (str(salary.id), {"reference": salary.reference})


def test_a_cancelled_salary_has_no_receipt(auth_client, salary):
    SalaryPayment.objects.filter(pk=salary.pk).update(
        status="CANCELLED",
        cancelled_at=salary.paid_at,
        cancelled_by=salary.paid_by,
        cancel_reason="Erreur",
    )
    assert auth_client(salary.teacher.user).get(url(salary)).status_code == 404


@pytest.mark.parametrize("role", ["SCHOOL_ADMIN", "CASHIER", "PARENT"])
def test_other_roles_are_refused(auth_client, school, salary, role):
    assert auth_client(UserFactory(school=school, role=role)).get(url(salary)).status_code == 403


def test_only_their_own_receipt(api_client, auth_client, school, other_school, salary):
    assert api_client.get(url(salary)).status_code == 401
    for stranger in (make_teacher(school), make_teacher(other_school)):
        response = auth_client(stranger.user).get(url(salary))
        assert (response.status_code, response.json()) == (404, {"detail": "Salaire introuvable."})
    salary.id = uuid.uuid4()
    assert auth_client(salary.teacher.user).get(url(salary)).status_code == 404
