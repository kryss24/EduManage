"""Grille de saisie : lecture, enregistrement ligne par ligne, audit."""

import datetime
from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.core.models import AuditLog
from apps.grades.models import ClassroomSequence, Grade
from apps.tenants.models import SchoolSettings
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import UserFactory

from .grade_helpers import line, make_grade, make_sequence, make_subject, read, save, stored

pytestmark = pytest.mark.django_db


def test_read_grid(direction, classroom, subject, sequence, students):
    make_student(classroom, last_name="Zang", is_active=False)
    english = make_subject(classroom, subject.teacher, "Anglais", coefficient=1)
    make_grade(students[0], subject, sequence, Decimal("14.5"))
    make_grade(students[0], english, sequence, Decimal("9.5"))
    body = read(direction, subject, sequence).json()
    assert [row["last_name"] for row in body["rows"]] == ["Abena", "Biyong", "Fotso"]
    # (14,5 × 4 + 9,5 × 1) ÷ 5
    assert (body["rows"][0]["value"], body["rows"][0]["average"]) == (14.5, 13.5)
    assert body["rows"][1] == {
        "student": str(students[1].id),
        "matricule": students[1].matricule,
        "first_name": "Prénom",
        "last_name": "Biyong",
        "value": None,
        "updated_at": None,
        "average": None,
    }
    assert body["subject"] == {
        "id": str(subject.id),
        "name": "Mathématiques",
        "coefficient": 4,
        "classroom": str(classroom.id),
        "classroom_name": "CP1",
        "teacher": str(subject.teacher_id),
        "teacher_name": str(subject.teacher),
        "teacher_section": "FR",
    }
    assert (body["sequence"]["number"], body["sequence"]["trimester"]) == (1, 1)
    assert body["sequence"]["academic_year_label"] == classroom.academic_year.label
    shown = {key: body[key] for key in body if key not in ("rows", "subject", "sequence")}
    assert shown == {
        "is_year_archived": False,
        "can_edit": True,
        "lock_reason": None,
        "workflow_status": "OPEN",
        "grade_step": 0.25,
        "graded_count": 1,
        "total_students": 3,
        "entry_status": "PARTIAL",
        "class_average": 14.5,
        "average_is_provisional": True,
    }


def test_NOTE_01_averages_are_recomputed_in_the_write_response(
    direction, classroom, subject, sequence, students
):
    english = make_subject(classroom, subject.teacher, "Anglais", coefficient=1)
    for student in students[:2]:
        make_grade(student, english, sequence, Decimal("10"))
    make_grade(students[1], subject, sequence, Decimal("20"))
    lines = [line(students[0], 15), line(students[1], None), line(students[2], 12.25)]
    body = save(direction, subject, sequence, lines).json()
    assert [row["average"] for row in body["results"]] == [14.0, 10.0, 12.25]
    assert body["class_average"] == 13.63  # (15 + 12,25) ÷ 2 = 13,625
    rows = read(direction, subject, sequence).json()["rows"]
    assert [row["average"] for row in rows] == [14.0, 10.0, 12.25]


def test_valid_lines_are_saved_despite_the_others(direction, subject, sequence, students):
    stranger = make_student(make_classroom(subject.school, "CP2"))
    values = [(students[0], 14.5), (students[1], 24), (students[2], None), (stranger, 12)]
    response = save(direction, subject, sequence, [line(s, v) for s, v in values])
    assert response.status_code == 200
    body = response.json()
    assert [(r["status"], r.get("code")) for r in body["results"]] == [
        ("saved", None),
        ("error", "out_of_range"),
        ("saved", None),
        ("error", "not_enrolled"),
    ]
    assert body["results"][1]["value"] == 24
    assert body["results"][1]["error"] == "La note doit être comprise entre 0 et 20."
    assert (body["saved_count"], body["error_count"]) == (2, 2)
    assert (body["graded_count"], body["entry_status"]) == (1, "PARTIAL")
    assert Grade.objects.count() == 1


@pytest.mark.parametrize(
    ("value", "code"),
    [
        (0, None),
        (20, None),
        (12.75, None),
        (-0.25, "out_of_range"),
        (20.25, "out_of_range"),
        (12.1, "invalid_step"),
        (12.000001, "invalid_step"),
        ("12", "invalid_value"),
        (True, "invalid_value"),
        ([12], "invalid_value"),
        ("1; DROP TABLE grades_grade", "invalid_value"),
    ],
)
def test_value_rules(direction, subject, sequence, students, value, code):
    result = save(direction, subject, sequence, [line(students[0], value)]).json()["results"][0]
    assert result.get("code") == code
    assert stored(students[0], subject) == (None if code else value)


def test_huge_number_is_an_ordinary_line_error(direction, subject, sequence, students):
    result = save(direction, subject, sequence, [line(students[0], 10**400)]).json()["results"][0]
    assert (result["code"], result["value"]) == ("out_of_range", None)


def test_existing_grades_survive_a_step_change(direction, school, subject, sequence, students):
    grade = make_grade(students[0], subject, sequence, Decimal("12.25"))
    SchoolSettings.objects.create(school=school, grade_step=Decimal("0.5"))
    assert read(direction, subject, sequence).json()["grade_step"] == 0.5
    body = save(
        direction, subject, sequence, [line(students[0], 12.25), line(students[1], 12.25)]
    ).json()
    assert [r["status"] for r in body["results"]] == ["saved", "error"]
    assert body["results"][1]["error"] == "La note doit être un multiple de 0,5."
    before = grade.updated_at
    grade.refresh_from_db()
    assert grade.updated_at == before


def test_same_student_twice_saves_neither(direction, subject, sequence, students):
    lines = [line(students[0], 12), line(students[0], 15), line(students[1], 10)]
    body = save(direction, subject, sequence, lines).json()
    codes = [r.get("code") for r in body["results"]]
    assert codes == ["duplicate_student", "duplicate_student", None]
    assert stored(students[0], subject) is None


def test_inactive_student_cannot_be_graded(direction, classroom, subject, sequence):
    student = make_student(classroom, is_active=False)
    result = save(direction, subject, sequence, [line(student, 12)]).json()["results"][0]
    assert result["code"] == "not_enrolled"


def test_author_and_date_follow_the_last_change(
    auth_client, direction, school, subject, sequence, students
):
    first = make_grade(students[0], subject, sequence, Decimal("12"))
    kept = make_grade(students[1], subject, sequence, Decimal("9"))
    save(direction, subject, sequence, [line(students[0], 13), line(students[1], 9)])
    old = (first.updated_at, kept.updated_at)
    first.refresh_from_db()
    kept.refresh_from_db()
    assert first.updated_at > old[0] and first.entered_by.role == "SCHOOL_ADMIN"
    assert kept.updated_at == old[1] and kept.entered_by == subject.teacher.user


def test_replaying_the_same_grid_changes_nothing(direction, subject, sequence, students):
    lines = [line(students[0], 12), line(students[1], None)]
    first = save(direction, subject, sequence, lines).json()
    assert save(direction, subject, sequence, lines).json() == first


@pytest.mark.parametrize(
    "lines",
    [
        [],
        "x",
        None,
        [{"value": 12}],
        [{"student": "x", "value": 12}],
        [{"student": "88888888-0000-4000-8000-000000000001"}],
        [{"student": "88888888-0000-4000-8000-000000000001", "value": 1}] * 501,
    ],
)
def test_malformed_body_is_refused_as_a_whole(direction, subject, sequence, lines):
    assert save(direction, subject, sequence, lines).status_code == 400


def test_missing_value_is_not_an_erasure(direction, subject, sequence, students):
    make_grade(students[0], subject, sequence, Decimal("12"))
    response = save(direction, subject, sequence, [{"student": str(students[0].id)}])
    assert response.json() == {"grades": ["Ligne 1 (note) : Ce champ est obligatoire."]}
    assert stored(students[0], subject) == 12


def test_conflict_detection_is_refused_rather_than_ignored(direction, subject, sequence, students):
    response = save(direction, subject, sequence, [line(students[0], 12)], detect_conflicts=True)
    assert response.status_code == 400 and "detect_conflicts" in response.json()
    assert not Grade.objects.exists()


def test_year_and_sequence_rules(direction, school, classroom, subject, students):
    year = classroom.academic_year
    sequence = make_sequence(year)
    other = make_classroom(school, "CP1", year=make_other_year(school))
    foreign = make_sequence(other.academic_year)
    assert read(direction, subject, foreign).status_code == 400
    assert save(direction, subject, foreign, [line(students[0], 12)]).status_code == 400
    # Année ni active ni archivée : lecture seule.
    old_subject = make_subject(other)
    old_student = make_student(other)
    grid = read(direction, old_subject, foreign).json()
    assert grid["can_edit"] is False and "année scolaire en cours" in grid["lock_reason"]
    refused = save(direction, old_subject, foreign, [line(old_student, 12)])
    assert (refused.status_code, refused.json()["code"]) == (409, "year_not_active")

    type(year).objects.filter(pk=year.pk).update(is_active=False, is_archived=True)
    refused = save(direction, subject, sequence, [line(students[0], 12)])
    assert (refused.status_code, refused.json()["code"]) == (409, "year_archived")
    grid = read(direction, subject, sequence).json()
    assert (grid["can_edit"], grid["is_year_archived"]) == (False, True)
    assert not Grade.objects.exists()


def make_other_year(school):
    from tests.factories import AcademicYearFactory

    return AcademicYearFactory(
        school=school,
        start_date=datetime.date(2025, 9, 1),
        end_date=datetime.date(2026, 6, 30),
    )


@pytest.mark.parametrize("status", ["SUBMITTED", "VALIDATED", "PUBLISHED"])
def test_locked_sequence_refuses_the_grid(direction, subject, sequence, students, status):
    """Même la direction doit d'abord renvoyer la séquence."""
    ClassroomSequence.objects.create(
        school=subject.school,
        classroom=subject.classroom,
        sequence=sequence,
        status=status,
        published_at=timezone.now() if status == "PUBLISHED" else None,
    )
    shown = read(direction, subject, sequence).json()
    assert (shown["can_edit"], shown["workflow_status"]) == (False, status)
    refused = save(direction, subject, sequence, [line(students[0], 12)])
    assert (refused.status_code, refused.json()["code"]) == (409, "sequence_locked")
    assert not Grade.objects.exists()


def test_audit_counts_without_values(direction, subject, sequence, students):
    make_grade(students[0], subject, sequence, Decimal("11"))
    make_grade(students[1], subject, sequence, Decimal("17.25"))
    lines = [line(students[0], 18.75), line(students[1], None), line(students[2], 13)]
    save(direction, subject, sequence, [*lines, line(students[2], 50)][:3])
    log = AuditLog.objects.get(action="save_grades")
    assert log.entity_id == str(subject.id)
    assert log.metadata == {
        "sequence": str(sequence.id),
        "created": 1,
        "updated": 1,
        "deleted": 1,
        "errors": 0,
    }


def queries(call):
    with CaptureQueriesContext(connection) as captured:
        assert call().status_code == 200
    return [q["sql"] for q in captured if "django_cache" not in q["sql"]]


def test_sixty_students_in_few_queries(auth_client, school, classroom, subject, sequence):
    client = auth_client(UserFactory(school=school))
    few = [make_student(classroom) for _ in range(2)]
    small = queries(lambda: save(client, subject, sequence, [line(s, 10) for s in few]))
    many = few + [make_student(classroom) for _ in range(58)]
    grown = queries(lambda: save(client, subject, sequence, [line(s, 12) for s in many]))
    # Deux requêtes de plus : la modification des deux premières notes.
    assert len(grown) <= len(small) + 2
    assert len(queries(lambda: read(client, subject, sequence))) < 10
    assert Grade.objects.filter(value=12).count() == 60
