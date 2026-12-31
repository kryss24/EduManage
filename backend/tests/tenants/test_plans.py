"""Quotas et fonctionnalités par offre."""

import threading
from dataclasses import replace

import pytest
from django.db import connection, transaction

from apps.academics.models import Classroom
from apps.core.exceptions import BusinessError
from apps.tenants.models import School
from apps.tenants.plans import PLAN_LIMITS, ensure_feature, ensure_quota
from tests.factories import (
    AcademicYearFactory,
    ClassroomFactory,
    EnrollmentFactory,
    LevelFactory,
    SchoolFactory,
    StudentFactory,
    UserFactory,
)

URL = "/api/academics/classrooms/"


@pytest.fixture
def small_plan(monkeypatch):
    """Limites réduites pour ne pas créer des centaines de lignes."""
    monkeypatch.setitem(
        PLAN_LIMITS,
        School.Plan.STARTER,
        replace(PLAN_LIMITS[School.Plan.STARTER], classrooms=2, students=2),
    )


def test_plan_table():
    table = {
        plan.value: (
            p.classrooms,
            p.students,
            p.sms_per_month,
            p.parent_space,
            p.parent_messages,
            p.logo,
            p.teacher_check_in,
            p.pupil_badges,
        )
        for plan, p in PLAN_LIMITS.items()
    }
    assert table == {
        "STARTER": (6, 200, 0, True, False, False, False, False),
        "STANDARD": (15, 600, 200, True, True, True, True, True),
        "PREMIUM": (None, None, None, True, True, True, True, True),
    }


def _fill(school, count):
    year = AcademicYearFactory(school=school, is_active=True)
    level = LevelFactory(school=school)
    for index in range(count):
        ClassroomFactory(school=school, academic_year=year, level=level, name=f"C{index}")
    return year, level


def _create(client, year, level, name="Nouvelle"):
    payload = {"academic_year": str(year.id), "level": str(level.id), "name": name}
    return client.post(URL, payload, format="json")


@pytest.mark.django_db
def test_classroom_quota(auth_client, school):
    year, level = _fill(school, 5)
    client = auth_client(UserFactory(school=school))
    assert _create(client, year, level, "Sixième").status_code == 201

    response = _create(client, year, level, "Septième")
    assert response.status_code == 409
    assert response.json()["code"] == "plan_quota_exceeded"
    assert "6 classes" in response.json()["detail"]
    assert Classroom.objects.filter(school=school).count() == 6


@pytest.mark.django_db
def test_downgrade_keeps_data_but_blocks_creation(auth_client, small_plan):
    school = SchoolFactory(plan="PREMIUM")
    year, level = _fill(school, 4)
    client = auth_client(UserFactory(school=school))
    assert _create(client, year, level, "Illimité").status_code == 201

    School.objects.filter(pk=school.pk).update(plan="STARTER")
    assert _create(client, year, level).status_code == 409
    assert Classroom.objects.filter(school=school).count() == 5
    first = Classroom.objects.filter(school=school).first()
    renamed = client.patch(f"{URL}{first.id}/", {"name": "Renommée"}, format="json")
    assert renamed.status_code == 200


@pytest.mark.django_db
def test_quota_counts_one_year_and_one_school(small_plan, school):
    _fill(school, 2)
    next_year = AcademicYearFactory(
        school=school, label="1990-1991", start_date="1990-09-01", end_date="1991-06-30"
    )
    other_school = SchoolFactory()
    _fill(other_school, 1)
    ensure_quota(school, "classrooms", academic_year=next_year)
    ensure_quota(other_school, "classrooms")
    with pytest.raises(BusinessError):
        ensure_quota(school, "classrooms")


@pytest.mark.django_db
def test_student_quota(small_plan, school):
    year, _level = _fill(school, 1)
    classroom = Classroom.objects.get(school=school)

    def enroll():
        EnrollmentFactory(
            school=school,
            student=StudentFactory(school=school),
            classroom=classroom,
            academic_year=year,
        )

    enroll()
    ensure_quota(school, "students")
    enroll()
    with pytest.raises(BusinessError) as error:
        ensure_quota(school, "students")
    assert error.value.detail["code"] == "plan_quota_exceeded"


@pytest.mark.parametrize("feature", ["parent_messages", "logo"])
def test_feature_by_plan(feature):
    ensure_feature(School(plan="STARTER"), "parent_space")
    ensure_feature(School(plan="STANDARD"), feature)
    ensure_feature(School(plan="PREMIUM"), feature)
    with pytest.raises(BusinessError) as error:
        ensure_feature(School(plan="STARTER"), feature)
    assert error.value.status_code == 403
    assert error.value.detail["code"] == "plan_feature_unavailable"


@pytest.mark.django_db(transaction=True)
def test_concurrent_creations_cannot_exceed_the_quota(small_plan):
    school = SchoolFactory()
    year, level = _fill(school, 1)
    barrier = threading.Barrier(2, timeout=10)
    outcomes = []

    def create(name):
        try:
            barrier.wait()
            with transaction.atomic():
                ensure_quota(school, "classrooms", academic_year=year)
                ClassroomFactory(school=school, academic_year=year, level=level, name=name)
            outcomes.append("ok")
        except BusinessError:
            outcomes.append("refusé")
        finally:
            connection.close()

    threads = [threading.Thread(target=create, args=(f"T{i}",)) for i in range(2)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=20)
    assert sorted(outcomes) == ["ok", "refusé"]
