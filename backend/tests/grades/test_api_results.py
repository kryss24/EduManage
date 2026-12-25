"""Avancement, notes enregistrées, synthèse de classe et notes d'un élève."""

import datetime
from decimal import Decimal

import pytest

from apps.academics.models import AcademicYear
from apps.tenants.models import SchoolSettings
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import AcademicYearFactory, EnrollmentFactory

from .grade_helpers import RECORDS, STATUSES, make_grade, make_sequence, make_subject

pytestmark = pytest.mark.django_db


@pytest.fixture
def english(classroom, subject):
    return make_subject(classroom, subject.teacher, "Anglais", coefficient=1)


@pytest.fixture
def second(classroom, sequence):
    return make_sequence(classroom.academic_year, 2)


@pytest.fixture
def graded(subject, english, sequence, second, students):
    """Abena : 14 puis 11 ; Biyong : 8 en première séquence ; Fotso : rien."""
    make_grade(students[0], subject, sequence, Decimal("15"))
    make_grade(students[0], english, sequence, Decimal("10"))
    make_grade(students[0], subject, second, Decimal("11"))
    make_grade(students[1], subject, sequence, Decimal("8"))
    return students


def set_today(monkeypatch, day):
    monkeypatch.setattr("apps.grades.api.access.school_today", lambda school: day)


def test_statuses(direction, classroom, subject, english, sequence, graded):
    for student in graded[1:]:
        make_grade(student, english, sequence, Decimal("12.25"))
    # Un élève parti ne compte plus, ni dans l'effectif ni dans les notes.
    gone = make_student(classroom, is_active=False)
    make_grade(gone, subject, sequence, Decimal("2"))
    make_subject(classroom, subject.teacher, "Sciences")
    body = direction.get(STATUSES, {"sequence": str(sequence.id)}).json()
    assert body["sequence"] == {"id": str(sequence.id), "number": 1, "trimester": 1}
    shown = [
        (r["subject_name"], r["entry_status"], r["graded_count"], r["class_average"])
        for r in body["results"]
    ]
    assert shown == [
        ("Anglais", "COMPLETE", 3, 11.5),
        ("Mathématiques", "PARTIAL", 2, 11.5),
        ("Sciences", "NOT_STARTED", 0, None),
    ]
    assert body["results"][0] == {
        "subject": str(english.id),
        "subject_name": "Anglais",
        "classroom": str(classroom.id),
        "classroom_name": "CP1",
        "coefficient": 1,
        "teacher": str(subject.teacher_id),
        "teacher_name": str(subject.teacher),
        "teacher_section": "FR",
        "graded_count": 3,
        "total_students": 3,
        "entry_status": "COMPLETE",
        "class_average": 11.5,
        "workflow_status": "OPEN",
        "can_edit": True,
    }


def test_class_without_students_is_not_started(direction, subject, sequence):
    row = direction.get(STATUSES).json()["results"][0]
    assert (row["entry_status"], row["total_students"]) == ("NOT_STARTED", 0)


@pytest.mark.parametrize(
    ("day", "number"),
    [
        (datetime.date(2026, 8, 1), 1),  # avant la rentrée
        (datetime.date(2026, 9, 10), 1),
        (datetime.date(2026, 10, 5), 1),  # entre deux séquences : celle qui finit
        (datetime.date(2026, 10, 20), 2),
        (datetime.date(2027, 8, 1), 2),
    ],
)
def test_default_sequence(direction, monkeypatch, subject, second, day, number):
    set_today(monkeypatch, day)
    assert direction.get(STATUSES).json()["sequence"]["number"] == number


def test_statuses_without_year_or_sequence(direction, school, classroom, subject):
    body = direction.get(STATUSES).json()
    assert body["sequence"] is None
    assert [(r["entry_status"], r["can_edit"]) for r in body["results"]] == [("NOT_STARTED", False)]
    AcademicYear.objects.update(is_active=False)
    assert direction.get(STATUSES).json() == {"sequence": None, "results": []}


def test_statuses_of_another_year(direction, school, classroom, subject, sequence):
    past = AcademicYearFactory(
        school=school,
        start_date=datetime.date(2025, 9, 1),
        end_date=datetime.date(2026, 6, 30),
    )
    old_class = make_classroom(school, "CP1", year=past)
    old_sequence = make_sequence(past)
    old_subject = make_subject(old_class)
    for params in ({"classroom": old_class.id}, {"sequence": old_sequence.id}):
        body = direction.get(STATUSES, params).json()
        assert body["sequence"]["id"] == str(old_sequence.id)
        assert [(r["subject"], r["can_edit"]) for r in body["results"]] == [
            (str(old_subject.id), False)
        ]
    mixed = {"classroom": classroom.id, "sequence": old_sequence.id}
    assert direction.get(STATUSES, mixed).status_code == 400
    assert direction.get(STATUSES, {"classroom": "x"}).status_code == 400


def test_records(direction, school, subject, sequence, graded):
    body = direction.get(RECORDS, {"page_size": 1}).json()
    # (15×4 + 10×1 + 11×4 + 8×4) ÷ 13 = 11,23 : toutes les pages comptent.
    assert body["summary"] == {
        "average": 11.23,
        "average_is_provisional": True,
        "pass_threshold": 10.0,
        "pass_count": 3,
        "fail_count": 1,
    }
    assert body["count"] == 4 and len(body["results"]) == 1
    row = direction.get(RECORDS, {"ordering": "-value"}).json()["results"][0]
    assert row.pop("id") and row.pop("updated_at")
    assert row == {
        "student": str(graded[0].id),
        "student_matricule": graded[0].matricule,
        "student_name": "Abena Prénom",
        "classroom": str(subject.classroom_id),
        "classroom_name": "CP1",
        "subject": str(subject.id),
        "subject_name": "Mathématiques",
        "coefficient": 4,
        "sequence": str(sequence.id),
        "sequence_number": 1,
        "value": 15.0,
        "pass_status": "PASS",
    }
    SchoolSettings.objects.create(school=school, pass_threshold=Decimal("15"))
    assert direction.get(RECORDS).json()["summary"]["pass_count"] == 1


def test_records_filters(direction, classroom, subject, english, second, graded):
    cases = [
        ({"student": graded[0].id}, 3),
        ({"subject": english.id}, 1),
        ({"sequence": second.id}, 1),
        ({"classroom": classroom.id, "search": "biyong"}, 1),
        ({"search": "anglais"}, 1),
        ({"search": "' OR 1=1 --"}, 0),
        ({"classroom": subject.id}, 0),
    ]
    for params, count in cases:
        body = direction.get(RECORDS, params).json()
        assert body["count"] == count, params
    assert body["summary"]["average"] is None
    assert direction.get(RECORDS, {"ordering": "entered_by__password"}).status_code == 400
    assert direction.get(RECORDS, {"student": "x"}).status_code == 400


def test_classroom_summary(direction, classroom, sequence, second, graded):
    url = f"/api/classrooms/{classroom.id}/grades-summary/"
    body = direction.get(url, {"sequence": str(sequence.id)}).json()
    assert body["workflow_status"] == "OPEN"
    assert [
        (s["last_name"], s["average"], s["graded_subjects_count"], s["total_subjects_count"])
        for s in body["students"]
    ] == [("Abena", 14.0, 2, 2), ("Biyong", 8.0, 1, 2), ("Fotso", None, 0, 2)]
    assert [(s["rank"], s["appreciation"]) for s in body["students"]] == [
        (1, "Très bien"),
        (2, "Passable"),
        (None, None),
    ]
    assert body["average_is_provisional"] is True
    assert [(p["label"], p["average"]) for p in body["evolution"]] == [
        ("Séq. 1", 11.0),
        ("Séq. 2", 11.0),
    ]
    assert body["evolution"][0]["sequence_id"] == str(sequence.id)


def test_classroom_summary_without_sequence(direction, classroom, students):
    body = direction.get(f"/api/classrooms/{classroom.id}/grades-summary/").json()
    assert (body["sequence"], body["evolution"], len(body["students"])) == (None, [], 3)


def test_student_grades(direction, classroom, subject, sequence, second, graded):
    url = f"/api/students/{graded[0].id}/grades/"
    body = direction.get(url).json()
    # Moyenne annuelle : (14 + 11) ÷ 2, chaque séquence pesant autant.
    assert (body["average"], body["pass_status"], body["pass_threshold"]) == (12.5, "PASS", 10)
    assert body["academic_year"] == str(classroom.academic_year_id)
    assert [(g["sequence_number"], g["subject_name"], g["value"]) for g in body["grades"]] == [
        (1, "Anglais", 10.0),
        (1, "Mathématiques", 15.0),
        (2, "Mathématiques", 11.0),
    ]
    assert [p["average"] for p in body["evolution"]] == [14.0, 11.0]

    one = direction.get(url, {"sequence": str(sequence.id)}).json()
    assert (one["average"], len(one["grades"]), len(one["evolution"])) == (14.0, 2, 2)
    maths = direction.get(url, {"subject": str(subject.id)}).json()
    assert (maths["average"], len(maths["grades"])) == (13.0, 2)


def test_student_without_grades_or_year(direction, students):
    url = f"/api/students/{students[2].id}/grades/"
    body = direction.get(url).json()
    assert (body["average"], body["pass_status"], body["grades"]) == (None, None, [])
    AcademicYear.objects.update(is_active=False)
    assert direction.get(url).json()["academic_year"] is None


def test_student_grades_of_a_past_year(direction, school, sequence, students):
    past = AcademicYearFactory(
        school=school,
        start_date=datetime.date(2025, 9, 1),
        end_date=datetime.date(2026, 6, 30),
    )
    old_class = make_classroom(school, "SIL", year=past)
    EnrollmentFactory(classroom=old_class, student=students[0])
    old_sequence = make_sequence(past)
    make_grade(students[0], make_subject(old_class), old_sequence, Decimal("17"))
    url = f"/api/students/{students[0].id}/grades/"
    assert direction.get(url).json()["grades"] == []
    for params in ({"academic_year": past.id}, {"sequence": old_sequence.id}):
        assert direction.get(url, params).json()["average"] == 17
    mixed = {"academic_year": past.id, "sequence": sequence.id}
    assert direction.get(url, mixed).status_code == 400


def test_query_count_does_not_grow(
    direction, django_assert_max_num_queries, classroom, sequence, graded
):
    for number in range(8):
        extra = make_classroom(classroom.school, f"CE{number}")
        subject = make_subject(extra)
        make_grade(make_student(extra), subject, sequence, Decimal("12"))
    for url in (
        STATUSES,
        RECORDS,
        f"/api/classrooms/{classroom.id}/grades-summary/",
        f"/api/students/{graded[0].id}/grades/",
    ):
        with django_assert_max_num_queries(16):
            assert direction.get(url).status_code == 200
