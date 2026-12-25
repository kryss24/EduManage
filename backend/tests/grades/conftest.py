import pytest

from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import UserFactory

from .grade_helpers import make_sequence, make_subject


@pytest.fixture
def classroom(school):
    return make_classroom(school)


@pytest.fixture
def sequence(classroom):
    return make_sequence(classroom.academic_year)


@pytest.fixture
def subject(classroom):
    return make_subject(classroom)


@pytest.fixture
def students(classroom):
    return [make_student(classroom, last_name=name) for name in ("Abena", "Biyong", "Fotso")]


@pytest.fixture
def direction(auth_client, school):
    return auth_client(UserFactory(school=school))
