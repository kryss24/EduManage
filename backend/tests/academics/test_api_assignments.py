"""Affectations des maîtres aux classes et clé `staffing` des classes."""

import threading

import pytest
from django.db import connection

from apps.academics.api.services import assign_teacher
from apps.academics.api.services.errors import AcademicConflictError
from apps.academics.models import ClassroomTeacher
from apps.core.models import AuditLog
from tests.factories import (
    AcademicYearFactory,
    ClassroomTeacherFactory,
    GradeFactory,
    SchoolFactory,
    SubjectFactory,
    TeacherFactory,
    UserFactory,
)

from .student_helpers import make_classroom

pytestmark = pytest.mark.django_db


@pytest.fixture
def classroom(school):
    return make_classroom(school)


@pytest.fixture
def direction(auth_client, school):
    return auth_client(UserFactory(school=school))


def url(classroom, assignment=None):
    base = f"/api/classrooms/{classroom.id}/teachers/"
    return f"{base}{assignment.id}/" if assignment else base


def assign(client, classroom, teacher, **fields):
    return client.post(url(classroom), {"teacher": str(teacher.id), **fields}, format="json")


@pytest.mark.parametrize(
    ("role", "expected"),
    [
        ("SCHOOL_ADMIN", [200, 201, 204]),
        ("TEACHER", [404, 403, 403]),
        ("PARENT", [403] * 3),
        ("CASHIER", [403] * 3),
    ],
)
def test_access_by_role(auth_client, school, classroom, role, expected):
    existing = ClassroomTeacherFactory(classroom=classroom)
    client = auth_client(UserFactory(school=school, role=role))
    assert [
        client.get(url(classroom)).status_code,
        assign(client, classroom, TeacherFactory(school=school, language_section="EN")).status_code,
        client.delete(url(classroom, existing)).status_code,
    ] == expected


def test_two_teachers_complete_a_class(direction, school, classroom):
    french = TeacherFactory(school=school, email="fr@ecole.test")
    created = assign(direction, classroom, french)
    assert created.status_code == 201
    assert set(created.json()) == {
        "assignment_id", "teacher_id", "first_name", "last_name", "email", "phone",
        "is_active", "section",
    }  # fmt: skip
    body = direction.get(url(classroom)).json()
    assert body["fr_teacher"]["email"] == "fr@ecole.test"
    assert (body["en_teacher"], body["is_complete"]) == (None, False)

    detail = f"/api/academics/classrooms/{classroom.id}/"
    shown = direction.get(detail).json()
    assert shown["staffing"]["FR"]["teacher_id"] == str(french.id)
    assert (shown["staffing"]["EN"], shown["staffing_complete"]) == (None, False)

    assign(direction, classroom, TeacherFactory(school=school, language_section="EN"))
    assert direction.get(url(classroom)).json()["is_complete"] is True
    assert direction.get(detail).json()["staffing_complete"] is True


def test_refused_assignments(direction, school, other_school, classroom):
    ClassroomTeacherFactory(classroom=classroom, section="FR")
    taken = assign(direction, classroom, TeacherFactory(school=school))
    assert (taken.status_code, taken.json()["code"]) == (409, "section_already_assigned")
    english = TeacherFactory(school=school, language_section="EN")
    assert "section" in assign(direction, classroom, english, section="FR").json()
    inactive = TeacherFactory(school=school, language_section="EN", is_active=False)
    assert "teacher" in assign(direction, classroom, inactive).json()
    foreign = TeacherFactory(school=other_school, language_section="EN")
    assert "teacher" in assign(direction, classroom, foreign).json()
    assert classroom.classroom_teachers.count() == 1


def test_one_teacher_can_have_several_classes(direction, school, classroom):
    teacher = TeacherFactory(school=school)
    assert assign(direction, classroom, teacher).status_code == 201
    assert assign(direction, make_classroom(school, "CP2"), teacher).status_code == 201


def test_removal(direction, school, classroom):
    subject = SubjectFactory(classroom=classroom)
    busy = classroom.classroom_teachers.get()
    refused = direction.delete(url(classroom, busy))
    assert refused.json()["code"] == "teacher_has_subjects_in_classroom"
    elsewhere = make_classroom(school, "CP2")
    assert direction.delete(url(elsewhere, busy)).status_code == 404
    subject.delete()
    assert direction.delete(url(classroom, busy)).status_code == 204
    log = AuditLog.objects.get(action="unassign_teacher")
    assert log.metadata == {"teacher": str(busy.teacher_id), "section": "FR"}


def test_archived_year_is_read_only(direction, school):
    year = AcademicYearFactory(school=school, is_archived=True)
    classroom = make_classroom(school, year=year)
    existing = ClassroomTeacherFactory(classroom=classroom)
    english = TeacherFactory(school=school, language_section="EN")
    assert direction.get(url(classroom)).status_code == 200
    assert assign(direction, classroom, english).json()["code"] == "year_archived"
    assert direction.delete(url(classroom, existing)).json()["code"] == "year_archived"


def test_SEC_01_other_school(direction, other_school):
    foreign = ClassroomTeacherFactory(classroom=make_classroom(other_school))
    assert direction.get(url(foreign.classroom)).status_code == 404
    assert assign(direction, foreign.classroom, foreign.teacher).status_code == 404
    assert direction.delete(url(foreign.classroom, foreign)).status_code == 404


def replace(client, assignment, teacher):
    body = {"teacher": str(teacher.id)}
    return client.post(f"{url(assignment.classroom, assignment)}replace/", body, format="json")


def test_replace_moves_the_post_and_its_subjects_only(direction, school, classroom):
    subject = SubjectFactory(classroom=classroom)
    assignment = classroom.classroom_teachers.get()
    old = assignment.teacher
    old.is_active = False  # cas courant : l'enseignant est déjà parti
    old.save()
    grade = GradeFactory(classroom=classroom, subject=subject)
    english = ClassroomTeacherFactory(classroom=classroom, section="EN").teacher
    reading = SubjectFactory(classroom=classroom, teacher=english)
    elsewhere = make_classroom(school, "CP2")
    ClassroomTeacherFactory(classroom=elsewhere, teacher=old)
    kept = SubjectFactory(classroom=elsewhere, teacher=old)
    new = TeacherFactory(school=school)

    response = replace(direction, assignment, new)
    assert (response.status_code, response.json()["teacher_id"]) == (200, str(new.id))
    author = grade.entered_by_id
    for item in (subject, reading, kept, grade):
        item.refresh_from_db()
    assert [subject.teacher, reading.teacher, kept.teacher] == [new, english, old]
    assert grade.entered_by_id == author
    log = AuditLog.objects.get(action="replace_teacher")
    assert log.metadata["teacher"] == {"old": str(old.id), "new": str(new.id)}
    assert log.metadata["subjects"] == [str(subject.id)]


def test_refused_replacements(direction, school, other_school, classroom):
    subject = SubjectFactory(classroom=classroom)
    assignment = classroom.classroom_teachers.get()
    for teacher in (
        assignment.teacher,
        TeacherFactory(school=school, language_section="EN"),
        TeacherFactory(school=school, is_active=False),
        TeacherFactory(school=other_school),
    ):
        refused = replace(direction, assignment, teacher)
        assert (refused.status_code, list(refused.json())) == (400, ["teacher"])
    new = TeacherFactory(school=school)
    foreign = ClassroomTeacherFactory(classroom=make_classroom(other_school))
    assert replace(direction, foreign, new).status_code == 404
    wrong_class = f"{url(make_classroom(school, 'CP2'), assignment)}replace/"
    assert direction.post(wrong_class, {"teacher": str(new.id)}).status_code == 404
    year = classroom.academic_year
    year.is_active, year.is_archived = False, True
    year.save()
    assert replace(direction, assignment, new).json()["code"] == "year_archived"
    subject.refresh_from_db()
    assert subject.teacher == assignment.teacher


@pytest.mark.parametrize("role", ["TEACHER", "PARENT", "CASHIER"])
def test_only_the_direction_replaces(auth_client, school, classroom, role):
    assignment = ClassroomTeacherFactory(classroom=classroom)
    client = auth_client(UserFactory(school=school, role=role))
    assert replace(client, assignment, TeacherFactory(school=school)).status_code == 403


@pytest.mark.django_db(transaction=True)
def test_simultaneous_assignments_leave_one_teacher():
    school = SchoolFactory()
    classroom = make_classroom(school)
    outcomes = []

    def work(teacher):
        try:
            assign_teacher(classroom, teacher, None)
            outcomes.append("ok")
        except AcademicConflictError as exc:
            outcomes.append(exc.detail["code"])
        finally:
            connection.close()

    teachers = TeacherFactory.create_batch(3, school=school)
    threads = [threading.Thread(target=work, args=(teacher,)) for teacher in teachers]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert sorted(outcomes) == ["ok", "section_already_assigned", "section_already_assigned"]
    assert ClassroomTeacher.objects.count() == 1
