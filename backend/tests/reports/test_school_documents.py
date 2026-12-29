"""Bulletins et cartes imprimés sur les documents de l'école."""

import io

import pytest
from pypdf import PdfReader

from apps.consents.models import PhotoConsent
from apps.core.models import AuditLog
from apps.grades.models import ReportCard
from apps.reports.exports import run_pending
from apps.reports.models import DocumentTemplate
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import StudentGuardianFactory, UserFactory
from tests.grades.workflow_helpers import publish_all

from .document_helpers import ask_export, get_card, text_of
from .template_helpers import (
    CARDS,
    REPORT_ZONES,
    URL,
    blank_image,
    marks,
    save_zones,
    used_template,
    zone,
)

pytestmark = pytest.mark.django_db
CARD = blank_image((856, 540))


def pages_of(response):
    return PdfReader(io.BytesIO(response.content)).pages


def images_in(response):
    return sum(len(page.images) for page in pages_of(response))


def add_photo(student):
    from apps.academics.models import StudentPhoto

    data = blank_image((40, 50), "JPEG")
    return StudentPhoto.objects.create(
        school=student.school,
        student=student,
        data=data,
        content_type="image/jpeg",
        byte_size=len(data),
        sha256="0" * 64,
    )


def refuse_photo(student):
    """Le refus seul, sans la suppression de la photo que l'application fait aussi."""
    parent = UserFactory(school=student.school, role="PARENT")
    link = StudentGuardianFactory(student=student, school=student.school)
    link.guardian.user = parent
    link.guardian.save()
    PhotoConsent.objects.create(
        school=student.school, student=student, user=parent, choice=PhotoConsent.Choice.REFUSED
    )


def print_cards(client, classroom, **options):
    return client.post(CARDS, {"classroom": str(classroom.id), **options}, format="json")


def test_a_published_report_card_keeps_its_template(
    direction, classroom, sequence, subject, complete
):
    zones = [*REPORT_ZONES[:3], marks(("subject", "value", "appreciation")), REPORT_ZONES[4]]
    template = used_template(direction, zones=[*zones, zone("teacher_signature", 230)])
    student = complete[0]
    preview = text_of(get_card(direction, student, sequence, preview="true").content)
    assert "APERÇU" in preview and "12,00 / 20" in preview and "Bulletin de notes" not in preview

    publish_all(direction, classroom, sequence)
    before = get_card(direction, student, sequence).content
    text = text_of(before)
    for expected in (f"{student.first_name} {student.last_name}", classroom.name, subject.name):
        assert expected in text
    assert "Trimestre 1, séquence 1" in text and str(subject.teacher) in text
    assert "APERÇU" not in text and len(PdfReader(io.BytesIO(before)).pages) == 1

    save_zones(direction, template["id"], [*zones, zone("rank", 220)])
    direction.post(f"{URL}{template['id']}/use/")
    assert get_card(direction, student, sequence).content == before
    direction.post(f"{URL}use-standard/", {"kind": "report_card"}, format="json")
    assert get_card(direction, student, sequence).content == before

    # Supprimé par l'école, gardé pour les bulletins déjà publiés.
    assert direction.delete(f"{URL}{template['id']}/").status_code == 204
    assert direction.get(URL).json()["results"] == []
    assert DocumentTemplate.objects.get().archived_at is not None
    assert get_card(direction, student, sequence).content == before


def test_without_a_template_nothing_changes(direction, sequence, published):
    text = text_of(get_card(direction, published[0], sequence).content)
    assert "Bulletin de notes" in text
    assert not ReportCard.objects.exclude(template_version=None).exists()


def test_a_template_never_changes_older_report_cards(direction, sequence, published):
    before = get_card(direction, published[0], sequence).content
    used_template(direction)
    assert get_card(direction, published[0], sequence).content == before


def test_an_export_uses_the_template(direction, classroom, sequence, complete):
    used_template(direction)
    publish_all(direction, classroom, sequence)
    job = ask_export(direction, classroom, sequence).json()
    assert run_pending() == 1
    assert direction.get(f"/api/documents/exports/{job['job_id']}/").json()["status"] == "COMPLETED"


@pytest.mark.parametrize("with_template", [True, False])
def test_the_photo_is_printed_unless_refused(direction, sequence, complete, with_template):
    if with_template:
        photo = zone("photo", 40, x=150, width=30, height=40)
        used_template(direction, zones=[*REPORT_ZONES, photo])
    shown, refused = complete[:2]

    def count(student):
        return images_in(get_card(direction, student, sequence, preview="true"))

    without = count(shown)
    for student in (shown, refused):
        add_photo(student)
    refuse_photo(refused)
    assert (count(shown), count(refused)) == (without + 1, without)


def test_the_cards_of_a_class(direction, school, classroom, students):
    response = print_cards(direction, classroom)
    assert response.status_code == 200, response.content
    assert response["Content-Type"] == "application/pdf"
    assert 'filename="cartes-' in response["Content-Disposition"]
    text = text_of(response.content)
    for student in students:
        assert student.matricule in text and student.last_name in text
    assert school.name in text and len(pages_of(response)) == 1
    log = AuditLog.objects.get(action="print_student_cards")
    assert (log.entity_id, log.metadata) == (str(classroom.id), {"cards": 3})


@pytest.mark.parametrize(
    ("options", "pages"),
    [({}, 2), ({"both_sides": True}, 4), ({"per_page": 8, "crop_marks": False}, 2)],
)
def test_sheets(direction, classroom, options, pages):
    for _ in range(12):
        make_student(classroom)
    assert len(pages_of(print_cards(direction, classroom, **options))) == pages


def test_chosen_pupils_on_the_template_of_the_school(direction, classroom, students):
    used_template(direction, "student_card", data=CARD)
    chosen, other = students[0], students[1]
    add_photo(chosen)
    response = print_cards(direction, classroom, students=[str(chosen.id)])
    text = text_of(response.content)
    assert chosen.matricule in text and other.matricule not in text
    assert images_in(response) == 2  # le fond et la photo
    assert "En cas de perte" not in text


def test_refused_prints(auth_client, direction, school, other_school, classroom, students):
    elsewhere = make_student(make_classroom(school, "CP2"))
    assert print_cards(direction, classroom, students=[str(elsewhere.id)]).status_code == 400
    assert print_cards(direction, make_classroom(school, "CP3")).status_code == 400  # classe vide
    assert print_cards(direction, classroom, per_page=9).status_code == 400
    assert print_cards(direction, make_classroom(other_school)).status_code == 404
    for role in ("TEACHER", "CASHIER", "PARENT"):
        client = auth_client(UserFactory(school=school, role=role))
        assert print_cards(client, classroom).status_code == 403
