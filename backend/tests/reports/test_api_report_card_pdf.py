"""Bulletin en PDF : figé, aperçu, droits, isolation."""

import io
from decimal import Decimal

import pytest
from PIL import Image
from pypdf import PdfReader

from apps.core.models import AuditLog
from apps.core.uploads import ProcessedImage
from apps.grades.models import Grade
from apps.tenants.identity import store_image
from apps.tenants.models import School, SchoolSettings
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import SuperAdminFactory, UserFactory
from tests.finance.payment_helpers import make_parent
from tests.grades.grade_helpers import make_grade, make_sequence, make_subject, make_teacher

from .document_helpers import get_card, text_of

pytestmark = pytest.mark.django_db


def images_in(response):
    return sum(len(page.images) for page in PdfReader(io.BytesIO(response.content)).pages)


def add_images(school):
    # Trois images différentes : un PDF n'enregistre qu'une fois deux images égales.
    for kind, color in (("logo", "navy"), ("stamp", "red"), ("signature", "black")):
        output = io.BytesIO()
        Image.new("RGB", (40, 40), color).save(output, "JPEG")
        store_image(school, kind, ProcessedImage(output.getvalue(), "image/jpeg", "a" * 64))


def test_a_published_report_card_shows_everything(direction, school, sequence, published):
    SchoolSettings.objects.create(school=school, head_name="Jeanne Mbarga", head_title="Directrice")
    student = published[0]
    response = get_card(direction, student, sequence)
    assert response.status_code == 200
    name = f'attachment; filename="bulletin-{student.matricule}-seq1.pdf"'
    assert response["Content-Disposition"] == name
    assert "private" in response["Cache-Control"]
    text = text_of(response.content)
    for expected in (
        school.name,
        f"{student.first_name} Abena",
        student.matricule,
        "CP1",
        "Séquence 1",
        "Trimestre 1",
        "Mathématiques",
        "48,00",  # 12 × coefficient 4
        "12,00 / 20",
        "13,00 / 20",  # moyenne de la classe
        "2e sur 3",
        "Bien",
        "Directrice",
        "Jeanne Mbarga",
    ):
        assert expected in text
    assert "APERÇU" not in text
    log = AuditLog.objects.get(action="download_report_card")
    assert (log.entity_id, log.metadata) == (str(student.id), {"sequence": 1})


def test_a_published_report_card_never_changes(
    direction, school, classroom, subject, sequence, published
):
    student = published[0]
    before = get_card(direction, student, sequence).content
    subject.coefficient, subject.name = 1, "Calcul"
    subject.save()
    Grade.objects.filter(student=student).update(value=Decimal("3"))
    bands = [{"min": 0, "label": "À revoir"}]
    SchoolSettings.objects.create(school=school, pass_threshold=15, appreciation_bands=bands)
    assert get_card(direction, student, sequence).content == before
    # L'aperçu d'un bulletin publié est le bulletin lui-même.
    assert get_card(direction, student, sequence, preview="true").content == before


def test_nothing_official_before_publication(direction, sequence, complete):
    response = get_card(direction, complete[0], sequence, preview="false")
    assert (response.status_code, response.json()["code"]) == (409, "sequence_not_published")


def test_a_preview_is_marked_and_unsigned(direction, teacher, school, classroom, sequence, subject):
    school.plan = School.Plan.STANDARD
    school.save()
    add_images(school)
    noted, absent = make_student(classroom), make_student(classroom)
    make_grade(noted, subject, sequence, Decimal("9"))
    make_subject(classroom, subject.teacher, "Anglais", 2)
    for client in (direction, teacher):
        response = get_card(client, noted, sequence, preview="true")
        text = text_of(response.content)
        assert "APERÇU" in text and "sans valeur officielle" in text
        assert "9,00 / 20" in text and "1er sur 2" in text
        assert "Anglais" in text and "—" in text
        assert "apercu-bulletin-" in response["Content-Disposition"]
        assert images_in(response) == 1  # le logo, ni cachet ni signature
    empty = text_of(get_card(direction, absent, sequence, preview="true").content)
    assert "— / 20" in empty
    assert not AuditLog.objects.filter(action="download_report_card").exists()


def test_the_official_report_card_is_signed(direction, school, sequence, published):
    school.plan = School.Plan.STANDARD
    school.save()
    assert images_in(get_card(direction, published[0], sequence)) == 0
    add_images(school)
    assert images_in(get_card(direction, published[0], sequence)) == 3
    school.plan = School.Plan.STARTER
    school.save()
    assert images_in(get_card(direction, published[0], sequence)) == 2


RIGHTS = {"SCHOOL_ADMIN": 200, "CASHIER": 403, "PARENT": 403}


@pytest.mark.parametrize("role", RIGHTS)
def test_rights(auth_client, school, sequence, published, role):
    client = auth_client(UserFactory(school=school, role=role))
    for preview in ("true", "false"):
        response = get_card(client, published[0], sequence, preview=preview)
        assert response.status_code == RIGHTS[role]


def test_a_parent_never_downloads_the_report_card_of_their_child(auth_client, sequence, published):
    parent = auth_client(make_parent(published[0]))
    for preview in ("true", "false"):
        assert get_card(parent, published[0], sequence, preview=preview).status_code == 403


def test_a_teacher_only_gets_their_classes(auth_client, teacher, school, sequence, published):
    assert get_card(teacher, published[0], sequence).status_code == 200
    colleague = auth_client(make_teacher(make_classroom(school, "CE1")).user)
    for preview in ("true", "false"):
        response = get_card(colleague, published[0], sequence, preview=preview)
        assert response.status_code == 404


def test_other_school_anonymous_and_super_admin(
    api_client, auth_client, school, sequence, published
):
    student = published[0]
    assert get_card(api_client, student, sequence).status_code == 401
    assert get_card(auth_client(UserFactory()), student, sequence).status_code == 404
    root = auth_client(SuperAdminFactory())
    assert get_card(root, student, sequence).status_code == 400
    root.defaults["HTTP_X_SCHOOL_ID"] = str(school.id)
    assert get_card(root, student, sequence).status_code == 200


def test_wrong_sequences(direction, classroom, sequence, published, other_school):
    student = published[0]
    foreign = make_sequence(make_classroom(other_school).academic_year)
    assert get_card(direction, student, foreign).status_code == 404
    url = f"/api/students/{student.id}/report-card.pdf"
    for params in ({}, {"sequence": "1"}, {"sequence": str(sequence.id), "preview": "peut-être"}):
        assert direction.get(url, params).status_code == 400


def test_pupils_without_a_report_card(direction, school, classroom, sequence, published):
    newcomer = make_student(classroom)
    for preview in ("true", "false"):
        assert get_card(direction, newcomer, sequence, preview=preview).status_code == 404


def test_a_departed_pupil_keeps_the_published_card_but_has_no_preview(
    direction, classroom, sequence, published
):
    student = published[0]
    student.is_active = False
    student.save()
    second = make_sequence(classroom.academic_year, 2)
    assert get_card(direction, student, sequence).status_code == 200
    assert get_card(direction, student, second, preview="true").status_code == 404


def test_queries_do_not_grow_with_the_subjects(
    direction, classroom, sequence, subject, students, django_assert_max_num_queries
):
    def count():
        with django_assert_max_num_queries(30) as captured:
            response = get_card(direction, students[0], sequence, preview="true")
            assert response.status_code == 200
        return len(captured)

    before = count()
    for number in range(8):
        extra = make_subject(classroom, subject.teacher, f"Matière {number}", 1)
        make_grade(students[0], extra, sequence, Decimal("10"))
    assert count() == before
