"""Reçu en PDF : contenu, annulation, droits, audit."""

import io

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from pypdf import PdfReader

from apps.core.demo.identity import _drawing
from apps.core.models import AuditLog
from apps.core.uploads import process_image
from apps.finance.models import Payment
from apps.finance.money import amount_in_words
from apps.tenants.identity import store_image
from apps.tenants.models import School, SchoolSettings
from tests.academics.student_helpers import make_student
from tests.factories import SuperAdminFactory, UserFactory
from tests.finance.payment_helpers import cancel, make_parent, make_paying_class, pay

from .document_helpers import receipt_url, text_of

pytestmark = pytest.mark.django_db


@pytest.fixture
def payment(auth_client, school):
    installments, (student,) = make_paying_class(school)
    cashier = UserFactory(school=school, role="CASHIER", first_name="Paul", last_name="Biya")
    response = pay(auth_client(cashier), student, installments[0], 27_500, note="Acompte")
    return Payment.objects.select_related("student", "receipt").get(pk=response.json()["id"])


def test_a_receipt_shows_everything(direction, school, payment):
    SchoolSettings.objects.create(school=school, address="Rue 12", receipt_footer="Non remboursé.")
    response = direction.get(receipt_url(payment.id), headers={"Accept": "application/pdf"})
    assert response.status_code == 200
    assert response["Content-Type"] == "application/pdf"
    number = payment.receipt.number
    assert response["Content-Disposition"] == f'attachment; filename="recu-{number}.pdf"'
    assert "private" in response["Cache-Control"]
    text = text_of(response.content)
    student = payment.student
    for expected in (
        number,
        school.name,
        "Rue 12",
        "Non remboursé.",
        f"{student.first_name} {student.last_name}",
        student.matricule,
        "CP1",
        "Inscription",
        "27 500 FCFA",
        amount_in_words(27_500),
        "Espèces",
        "Paul Biya",
        "Acompte",
        payment.receipt.integrity_code,
        "PAYÉ",
    ):
        assert expected in text
    assert "ANNULÉ" not in text
    log = AuditLog.objects.get(action="download_receipt")
    assert (log.entity_id, log.metadata) == (str(payment.id), {"number": number})


def test_the_logo_is_printed_when_the_plan_includes_it(direction, school, payment):
    def images():
        content = direction.get(receipt_url(payment.id)).content
        return len(PdfReader(io.BytesIO(content)).pages[0].images)

    store_image(school, "logo", process_image(SimpleUploadedFile("l.png", _drawing())))
    School.objects.filter(pk=school.pk).update(plan="STARTER")
    assert images() == 0
    School.objects.filter(pk=school.pk).update(plan="STANDARD")
    assert images() == 1


def test_the_time_is_that_of_the_school(direction, payment):
    # Douala est à UTC+1 : 23 h 30 UTC est déjà le lendemain.
    Payment.objects.filter(pk=payment.pk).update(paid_at="2026-12-24T23:30:00Z")
    text = text_of(direction.get(receipt_url(payment.id)).content)
    assert "25/12/2026 à 00:30" in text


def test_a_cancelled_receipt_says_so(direction, payment):
    cancel(direction, payment.id, "Saisie en double")
    text = text_of(direction.get(receipt_url(payment.id)).content)
    assert text.count("ANNULÉ") == 2  # filigrane et tampon
    assert "Motif : Saisie en double" in text
    assert "Paiement annulé le" in text and "par Prénom Utilisateur" in text
    assert "ne fait plus foi" in text and "PAYÉ" not in text


RIGHTS = {"SCHOOL_ADMIN": 200, "CASHIER": 200, "TEACHER": 403, "PARENT": 404}


@pytest.mark.parametrize("role", RIGHTS)
def test_rights(auth_client, school, payment, role):
    client = auth_client(UserFactory(school=school, role=role))
    response = client.get(receipt_url(payment.id), headers={"Accept": "application/pdf"})
    assert response.status_code == RIGHTS[role]
    if response.status_code != 200:
        assert response["Content-Type"] == "application/json"
        assert "detail" in response.json()
        assert not AuditLog.objects.filter(action="download_receipt").exists()


def test_a_parent_only_gets_the_receipts_of_their_children(auth_client, payment):
    parent = auth_client(make_parent(payment.student))
    assert parent.get(receipt_url(payment.id)).status_code == 200
    neighbour = make_student(payment.installment.fee_config.classroom)
    assert auth_client(make_parent(neighbour)).get(receipt_url(payment.id)).status_code == 404


def test_other_school_anonymous_and_super_admin(api_client, auth_client, school, payment):
    url = receipt_url(payment.id)
    assert api_client.get(url).status_code == 401
    stranger = auth_client(UserFactory()).get(url)
    assert (stranger.status_code, stranger.json()) == (404, {"detail": "Paiement introuvable."})
    root = auth_client(SuperAdminFactory())
    assert root.get(url).status_code == 400
    assert root.get(url, headers={"X-School-Id": str(school.id)}).status_code == 200
