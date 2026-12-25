"""Droits sur les notes : rôles, matières de l'enseignant, isolation."""

from decimal import Decimal

import pytest

from apps.grades.models import Grade
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import SuperAdminFactory, UserFactory

from .grade_helpers import (
    GRID,
    RECORDS,
    STATUSES,
    line,
    make_grade,
    make_sequence,
    make_subject,
    make_teacher,
    read,
    save,
)

pytestmark = pytest.mark.django_db


@pytest.mark.parametrize(
    ("role", "status"),
    [("SCHOOL_ADMIN", 200), ("PARENT", 403), ("CASHIER", 403)],
)
def test_access_by_role(auth_client, school, classroom, subject, sequence, students, role, status):
    client = auth_client(UserFactory(school=school, role=role))
    responses = [
        read(client, subject, sequence),
        save(client, subject, sequence, [line(students[0], 12)]),
        client.get(STATUSES),
        client.get(RECORDS),
        client.get(f"/api/students/{students[0].id}/grades/"),
        client.get(f"/api/classrooms/{classroom.id}/grades-summary/"),
    ]
    assert [r.status_code for r in responses] == [status] * 6
    assert Grade.objects.exists() == (status == 200)


def test_anonymous_is_rejected(api_client):
    assert [api_client.get(url).status_code for url in (GRID, STATUSES, RECORDS)] == [401] * 3


def test_super_admin_uses_the_school_header(auth_client, school, subject, sequence, students):
    client = auth_client(SuperAdminFactory())
    assert client.get(RECORDS).status_code == 400
    client.credentials(
        HTTP_AUTHORIZATION=client._credentials["HTTP_AUTHORIZATION"],
        HTTP_X_SCHOOL_ID=str(school.id),
    )
    assert save(client, subject, sequence, [line(students[0], 12)]).status_code == 200
    assert Grade.objects.get().entered_by.role == "SUPER_ADMIN"


def test_teacher_grades_only_their_subjects(auth_client, school, classroom, sequence, students):
    mine = make_subject(classroom)
    colleague = make_subject(classroom, make_teacher(classroom, "EN"), "Anglais")
    elsewhere = make_subject(make_classroom(school, "CP2"))
    client = auth_client(mine.teacher.user)
    lines = [line(students[0], 12)]
    for subject, status in ((mine, 200), (colleague, 403), (elsewhere, 404)):
        assert read(client, subject, sequence).status_code == status
        assert save(client, subject, sequence, lines).status_code == status
    assert [g.subject for g in Grade.objects.all()] == [mine]
    shown = client.get(STATUSES).json()["results"]
    assert [row["subject"] for row in shown] == [str(mine.id)]


def test_replaced_teacher_loses_the_subject(auth_client, classroom, subject, sequence, students):
    former = subject.teacher
    client = auth_client(former.user)
    assert read(client, subject, sequence).status_code == 200
    assignment = classroom.classroom_teachers.get(teacher=former)
    substitute = make_teacher(make_classroom(classroom.school, "CP2"))
    assignment.teacher = substitute
    assignment.save()
    subject.teacher = substitute
    subject.save()
    assert save(client, subject, sequence, [line(students[0], 12)]).status_code == 404


def test_teacher_reads_the_results_of_their_classes(
    auth_client, school, classroom, subject, sequence, students
):
    english = make_subject(classroom, make_teacher(classroom, "EN"), "Anglais", coefficient=1)
    make_grade(students[0], subject, sequence, Decimal("10"))
    make_grade(students[0], english, sequence, Decimal("15"))
    other_class = make_classroom(school, "CP2")
    stranger = make_student(other_class)
    make_grade(stranger, make_subject(other_class), sequence, Decimal("8"))
    client = auth_client(subject.teacher.user)
    assert client.get(RECORDS).json()["count"] == 2
    assert client.get(f"/api/students/{students[0].id}/grades/").json()["average"] == 11
    assert client.get(f"/api/students/{stranger.id}/grades/").status_code == 404
    assert client.get(f"/api/classrooms/{classroom.id}/grades-summary/").status_code == 200
    assert client.get(f"/api/classrooms/{other_class.id}/grades-summary/").status_code == 404
    assert client.get(STATUSES, {"classroom": str(other_class.id)}).status_code == 404


def test_other_school_is_invisible(direction, other_school, subject, sequence, students):
    foreign_class = make_classroom(other_school)
    foreign_subject = make_subject(foreign_class)
    foreign_sequence = make_sequence(foreign_class.academic_year)
    foreign_student = make_student(foreign_class)
    make_grade(foreign_student, foreign_subject, foreign_sequence, Decimal("12"))
    lines = [line(foreign_student, 5)]
    for chosen in ((foreign_subject, foreign_sequence), (subject, foreign_sequence)):
        assert read(direction, *chosen).status_code == 404
        assert save(direction, *chosen, lines).status_code == 404
    result = save(direction, subject, sequence, lines).json()["results"][0]
    assert result["code"] == "not_enrolled"
    for url in (
        f"/api/students/{foreign_student.id}/grades/",
        f"/api/classrooms/{foreign_class.id}/grades-summary/",
        f"{STATUSES}?classroom={foreign_class.id}",
        f"{STATUSES}?sequence={foreign_sequence.id}",
        f"/api/students/{students[0].id}/grades/?sequence={foreign_sequence.id}",
    ):
        assert direction.get(url).status_code == 404
    year = foreign_class.academic_year_id
    url = f"/api/students/{students[0].id}/grades/?academic_year={year}"
    assert direction.get(url).status_code == 400
    assert direction.get(f"{RECORDS}?subject={foreign_subject.id}").json()["count"] == 0
    assert Grade.objects.get().value == 12


def test_forged_fields_are_ignored(direction, school, other_school, subject, sequence, students):
    forged = {
        **line(students[0], 12),
        "school": str(other_school.id),
        "entered_by": str(subject.teacher.user_id),
        "average": 20,
    }
    save(direction, subject, sequence, [forged], school=str(other_school.id))
    grade = Grade.objects.get()
    assert grade.school == school and grade.entered_by.role == "SCHOOL_ADMIN"
