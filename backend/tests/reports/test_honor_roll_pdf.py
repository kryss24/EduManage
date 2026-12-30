"""Impression des tableaux d'honneur, sur le document d'EduManage ou celui de l'école."""

import pytest

from apps.consents.models import PhotoConsent
from apps.core.models import AuditLog
from tests.factories import UserFactory

from .document_helpers import text_of
from .template_helpers import blank_pdf, send, used_template, zone
from .test_school_documents import add_photo, images_in, pages_of, refuse_photo

URL = "/api/honor-rolls/"
HONOR_ZONES = [zone("student_name", 60), zone("period", 80), zone("issued_on", 150)]
LANDSCAPE = blank_pdf(size=(841.9, 595.3), text="Notre modèle")


@pytest.fixture
def rolled(direction, classroom, published):
    """Séquence 1 : Biyong 15 et, à 12 de moyenne minimale, toute la classe."""
    sent = {"frequency": "SEQUENCE", "min_average": 12}
    assert direction.patch(f"{URL}settings/", sent, format="json").status_code == 200
    post(direction, "apply", classroom)
    return published


def post(client, action, classroom, **fields):
    data = {"classroom": str(classroom.id), "period": "S1", **fields}
    return client.post(f"{URL}{action}/", data, format="json")


def test_one_page_for_each_pupil(direction, school, classroom, rolled):
    response = post(direction, "print", classroom)
    assert response.status_code == 200, response.content
    assert response["Content-Type"] == "application/pdf"
    assert 'filename="tableaux-honneur-' in response["Content-Disposition"]
    pages = pages_of(response)
    assert len(pages) == 3 and pages[0].mediabox.width > pages[0].mediabox.height
    text = text_of(response.content)
    assert "Tableau d'honneur" in text and school.name in text
    assert "pour sa moyenne de 15,00 / 20 à la séquence 1" in text
    log = AuditLog.objects.get(action="print_honor_rolls")
    assert log.metadata == {"period": "S1", "documents": 3}


def test_a_removed_pupil_is_not_printed(direction, classroom, rolled):
    abena, biyong, _ = rolled
    post(direction, "remove", classroom, student=str(abena.id), reason="Conduite")
    text = text_of(post(direction, "print", classroom).content)
    assert "Abena" not in text and "Biyong" in text and "Conduite" not in text
    refused = post(direction, "print", classroom, students=[str(abena.id)])
    assert refused.status_code == 400
    chosen = post(direction, "print", classroom, students=[str(biyong.id)])
    assert len(pages_of(chosen)) == 1


def test_the_photo_unless_refused(direction, classroom, rolled):
    shown, refused, _ = rolled
    for student in (shown, refused):
        add_photo(student)
    refuse_photo(refused)
    assert PhotoConsent.objects.count() == 1
    assert images_in(post(direction, "print", classroom, students=[str(shown.id)])) == 1
    assert images_in(post(direction, "print", classroom, students=[str(refused.id)])) == 0


def test_the_document_of_the_school(direction, classroom, rolled):
    template = used_template(direction, "honor_roll", zones=HONOR_ZONES, data=LANDSCAPE)
    assert (template["width"], template["height"]) == (297, 210)
    response = post(direction, "print", classroom, students=[str(rolled[1].id)])
    text = text_of(response.content)
    assert "Biyong" in text and "Séquence 1" in text and "décerné" not in text
    assert images_in(response) == 1  # le fond
    example = direction.get(f"/api/document-templates/{template['id']}/example/")
    assert "EXEMPLE" in text_of(example.content)


def test_the_zones_of_an_honor_roll(direction):
    template = send(direction, "honor_roll", data=LANDSCAPE).json()
    assert template["missing_zones"] == ["student_name", "period"]
    assert send(direction, "honor_roll", data=blank_pdf(pages=2)).status_code == 400
    url = f"/api/document-templates/{template['id']}/"
    refused = direction.patch(url, {"zones": [zone("birth_date", 10)]}, format="json")
    assert refused.status_code == 400


def test_refused_prints(auth_client, direction, school, classroom, rolled):
    waiting = post(direction, "print", classroom, period="S2")
    assert (waiting.status_code, waiting.json()["code"]) == (409, "honor_roll_not_ready")
    direction.patch(f"{URL}settings/", {"min_average": 20}, format="json")
    post(direction, "apply", classroom)
    empty = post(direction, "print", classroom)
    assert (empty.status_code, empty.json()["code"]) == (409, "empty_honor_roll")
    for role in ("TEACHER", "CASHIER", "PARENT"):
        client = auth_client(UserFactory(school=school, role=role))
        assert post(client, "print", classroom).status_code == 403
