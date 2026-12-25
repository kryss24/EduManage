import pytest
from rest_framework.test import APIClient

from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import UserFactory

from .grade_helpers import make_sequence, make_subject
from .workflow_helpers import grade_class


@pytest.fixture
def auth_client(login_as):
    """Un client par compte : ces tests en font agir plusieurs tour à tour."""

    def connect(user):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_as(client, user)}")
        return client

    return connect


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


@pytest.fixture
def complete(subject, sequence, students):
    """Abena et Fotso ont 12, Biyong 15 : toutes les notes sont saisies."""
    grade_class(subject, sequence, students, "12", "15", "12")
    return students
