"""Tableau de bord de l'enseignant : son périmètre et lui seul."""

import pytest

from apps.academics.models import Student, Subject
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import AcademicYearFactory, SchoolFactory, UserFactory
from tests.grades.grade_helpers import STATUSES, make_grade, make_subject, make_teacher

pytestmark = pytest.mark.django_db

URL = "/api/dashboards/teacher/"


def test_current_sequence_and_trend(teacher, scene):
    data = teacher.get(URL).json()
    assert data["sequence"]["number"] == 2
    assert (data["classrooms_count"], data["students_count"]) == (1, 3)
    assert (data["entered_count"], data["expected_count"]) == (3, 3)
    (classroom,) = data["classrooms"]
    assert (classroom["classroom_name"], classroom["workflow_status"]) == ("CP1", "SUBMITTED")
    (subject,) = classroom["subjects"]
    assert (subject["subject_name"], subject["entry_status"]) == ("Mathématiques", "COMPLETE")
    assert [(p["sequence_number"], p["average"]) for p in subject["evolution"]] == [
        (1, 12.0),
        (2, 2.0),
    ]


def test_incomplete_sequence_gives_no_trend(auth_client, scene):
    make_student(scene.second)
    client = auth_client(scene.reading.teacher.user)
    make_grade(scene.alone, scene.reading, scene.sequences[1], "14")
    data = client.get(URL).json()
    (subject,) = data["classrooms"][0]["subjects"]
    assert (subject["entered_count"], subject["expected_count"]) == (1, 2)
    assert subject["entry_status"] == "PARTIAL"
    # Un élève arrivé après la publication ne retire pas la séquence publiée.
    assert [p["sequence_number"] for p in subject["evolution"]] == [1]


def test_colleague_subjects_stay_hidden(auth_client, scene):
    colleague = make_teacher(scene.first, section="EN")
    make_subject(scene.first, colleague, name="English")
    data = auth_client(scene.maths.teacher.user).get(URL).json()
    assert [row["subject_name"] for row in data["classrooms"][0]["subjects"]] == ["Mathématiques"]
    mine = auth_client(colleague.user).get(URL).json()
    assert [row["subject_name"] for row in mine["classrooms"][0]["subjects"]] == ["English"]
    assert (mine["entered_count"], mine["expected_count"]) == (0, 3)


def test_same_progress_as_the_grades_api(teacher, direction, scene):
    Student.objects.filter(pk=scene.students[0].pk).update(is_active=False)
    for _ in range(2):
        shown = teacher.get(URL).json()["classrooms"][0]["subjects"]
        source = teacher.get(STATUSES).json()["results"]
        assert [(r["entered_count"], r["expected_count"]) for r in shown] == [
            (r["graded_count"], r["total_students"]) for r in source
        ]
        for step in ("validate", "publish"):
            direction.post(
                f"/api/grades/workflow/{step}/",
                {
                    "classroom": str(scene.first.id),
                    "sequence": str(scene.sequences[1].id),
                    "confirm_irreversible": True,
                },
                format="json",
            )


def test_teacher_without_class_or_year(auth_client, scene, school):
    client = auth_client(UserFactory(school=school, role="TEACHER"))
    data = client.get(URL).json()
    assert (data["academic_year"], data["classrooms"]) == (str(scene.year.id), [])
    empty = SchoolFactory()
    data = auth_client(UserFactory(school=empty, role="TEACHER")).get(URL).json()
    assert (data["academic_year"], data["sequence"], data["classrooms"]) == (None, None, [])


def test_year_without_sequence(auth_client, school):
    AcademicYearFactory(school=school, is_active=True)
    subject = make_subject(make_classroom(school))
    data = auth_client(subject.teacher.user).get(URL).json()
    assert data["sequence"] is None
    assert data["classrooms"][0]["workflow_status"] == "OPEN"


def test_published_average_survives_a_change(teacher, scene):
    Subject.objects.filter(pk=scene.maths.pk).update(coefficient=9)
    make_student(scene.first)
    trend = teacher.get(URL).json()["classrooms"][0]["subjects"][0]["evolution"]
    assert trend[0]["average"] == 12.0
