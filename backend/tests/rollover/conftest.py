"""Année 2026-2027 : CP1 A, CP1 B, CP2 A, CP2 B et CM2, avec ses 6 séquences."""

import datetime

import pytest

from tests.factories import (
    AcademicYearFactory,
    ClassroomFactory,
    ClassroomTeacherFactory,
    LevelFactory,
    SchoolFactory,
    SequenceFactory,
    SubjectFactory,
    UserFactory,
)


@pytest.fixture
def school(db):
    return SchoolFactory(plan="PREMIUM")


@pytest.fixture
def direction(auth_client, school):
    return auth_client(UserFactory(school=school))


@pytest.fixture
def year(school):
    year = AcademicYearFactory(
        school=school,
        label="2026-2027",
        start_date=datetime.date(2026, 9, 1),
        end_date=datetime.date(2027, 6, 30),
        is_active=True,
    )
    for number in range(1, 7):
        start = datetime.date(2026, 9, 1) + datetime.timedelta(days=45 * (number - 1))
        SequenceFactory(
            academic_year=year,
            number=number,
            start_date=start,
            end_date=start + datetime.timedelta(days=40),
        )
    return year


@pytest.fixture
def classes(year):
    school = year.school
    levels = {
        name: LevelFactory(school=school, name=name, order=order)
        for order, name in enumerate(("CP1", "CP2", "CM2"), start=1)
    }
    return {
        name: ClassroomFactory(academic_year=year, level=levels[name[:3]], name=name)
        for name in ("CP1 A", "CP1 B", "CP2 A", "CP2 B", "CM2")
    }


@pytest.fixture
def french(classes):
    """Français de CP1 A, avec une matière."""
    post = ClassroomTeacherFactory(classroom=classes["CP1 A"], section="FR")
    SubjectFactory(classroom=post.classroom, teacher=post.teacher, name="Lecture", coefficient=3)
    return post.teacher
