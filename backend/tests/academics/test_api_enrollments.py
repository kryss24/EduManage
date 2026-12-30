"""Inscriptions : places, quota, changement de classe, archives, concurrence."""

import threading

import pytest
from django.db import connection

from apps.academics.api.services import create_student
from apps.academics.models import Enrollment, Student
from apps.tenants.models import School
from apps.tenants.plans import PLAN_LIMITS, PlanLimits
from tests.factories import (
    AcademicYearFactory,
    GradeFactory,
    SchoolFactory,
    SequenceFactory,
    SubjectFactory,
    UserFactory,
)

from .student_helpers import URL, create, make_classroom, make_student, patch


@pytest.fixture
def direction(auth_client, school):
    return auth_client(UserFactory(school=school))


@pytest.fixture
def small_plan(monkeypatch):
    monkeypatch.setitem(
        PLAN_LIMITS,
        School.Plan.STARTER,
        PlanLimits(6, 2, 0, parent_space=True, parent_messages=False, logo=False),
    )


def add_grade(student, classroom, admin):
    subject = SubjectFactory(classroom=classroom)
    sequence = SequenceFactory(academic_year=classroom.academic_year)
    return GradeFactory(
        school=classroom.school,
        student=student,
        subject=subject,
        sequence=sequence,
        entered_by=admin,
    )


def assert_conflict(response, code):
    assert (response.status_code, response.json()["code"]) == (409, code)


@pytest.mark.django_db
def test_full_class_refuses_until_a_student_leaves(direction, school):
    classroom = make_classroom(school, capacity=1)
    student = make_student(classroom)
    assert_conflict(create(direction, classroom), "classroom_full")
    assert Student.objects.count() == 1

    assert patch(direction, student, is_active=False).status_code == 200
    assert create(direction, classroom).status_code == 201
    assert_conflict(patch(direction, student, is_active=True), "classroom_full")

    # Le nombre d'élèves affiché suit la même règle que les places.
    shown = direction.get(f"/api/academics/classrooms/{classroom.id}/").json()
    assert (shown["students_count"], shown["capacity"]) == (1, 1)

    other = make_classroom(school, "CP2", capacity=1)
    moved = patch(direction, student, is_active=True, classroom=str(other.id))
    assert moved.json()["current_enrollment"]["classroom_name"] == "CP2"


@pytest.mark.django_db
def test_quota_applies_to_creation_and_reactivation(direction, school, small_plan):
    classroom = make_classroom(school)
    first = make_student(classroom)
    make_student(classroom)
    assert_conflict(create(direction, classroom), "plan_quota_exceeded")
    patch(direction, first, is_active=False)
    assert create(direction, classroom).status_code == 201
    assert_conflict(patch(direction, first, is_active=True), "plan_quota_exceeded")


@pytest.mark.django_db
def test_change_class_without_grades(direction, school):
    old, new = make_classroom(school), make_classroom(school, "CP2", capacity=1)
    student = make_student(old)
    assert patch(direction, student, classroom=str(new.id)).status_code == 200
    assert Enrollment.objects.get(student=student).classroom == new
    # Renvoyer la même classe, même complète, ne change rien.
    assert patch(direction, student, classroom=str(new.id)).status_code == 200


@pytest.mark.django_db
def test_grades_block_class_change_and_deletion(direction, school):
    old, new = make_classroom(school), make_classroom(school, "CP2")
    student = make_student(old)
    add_grade(student, old, UserFactory(school=school))
    response = patch(direction, student, first_name="Zoé", classroom=str(new.id))
    assert_conflict(response, "student_has_grades")
    student.refresh_from_db()
    assert student.first_name != "Zoé"  # tout ou rien
    assert patch(direction, student, first_name="Zoé", classroom=str(old.id)).status_code == 200
    assert_conflict(direction.delete(f"{URL}{student.id}/"), "student_has_dependencies")


@pytest.mark.django_db
def test_years_archived_and_upcoming(direction, school):
    current = make_classroom(school)
    archived, upcoming = (
        make_classroom(school, name, year=AcademicYearFactory(
            school=school, start_date=f"{year}-09-01", end_date=f"{year + 1}-06-30",
            is_archived=is_archived,
        ))
        for name, year, is_archived in [("Vieille", 2001, True), ("Future", 2040, False)]
    )  # fmt: skip
    assert_conflict(create(direction, archived), "year_archived")
    refused = create(direction, upcoming)
    assert refused.status_code == 400
    assert list(refused.json()) == ["classroom"]

    student = make_student(current)
    assert_conflict(patch(direction, student, classroom=str(archived.id)), "year_archived")
    # Réinscription préparée pour l'année suivante : l'inscription en cours reste.
    assert patch(direction, student, classroom=str(upcoming.id)).status_code == 200
    assert student.enrollments.count() == 2

    alumni = make_student(archived)
    assert_conflict(direction.delete(f"{URL}{alumni.id}/"), "student_has_dependencies")


@pytest.mark.django_db(transaction=True)
def test_concurrent_creations_get_distinct_numbers_and_respect_capacity(rf):
    school = SchoolFactory()
    classroom = make_classroom(school, capacity=3)
    request = rf.post(URL)
    request.user = UserFactory(school=school)
    barrier = threading.Barrier(4, timeout=10)
    outcomes = []

    def run(index):
        data = {
            "first_name": f"É{index}",
            "last_name": "Test",
            "birth_date": "2018-01-01",
            "gender": "F",
            "classroom": classroom,
            "guardians": [{"last_name": "Commun", "phone": "699000000"}],
        }
        try:
            barrier.wait()
            outcomes.append(create_student(school, data, request)[0].matricule)
        except Exception as exc:
            outcomes.append(getattr(exc, "detail", None) or repr(exc))
        finally:
            connection.close()

    threads = [threading.Thread(target=run, args=(index,)) for index in range(4)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=30)
    numbers = sorted(outcome for outcome in outcomes if isinstance(outcome, str))
    assert numbers == ["MAT-2026-00001", "MAT-2026-00002", "MAT-2026-00003"], outcomes
    refused = [outcome for outcome in outcomes if not isinstance(outcome, str)]
    assert [outcome["code"] for outcome in refused] == ["classroom_full"]
    # Le même téléphone ne crée qu'un tuteur, même en parallèle.
    assert school.academics_guardian_set.count() == 1
