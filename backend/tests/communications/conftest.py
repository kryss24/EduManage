import pytest

from tests.factories import SchoolFactory
from tests.finance.payment_helpers import make_parent
from tests.grades.conftest import (  # noqa: F401
    auth_client,
    classroom,
    complete,
    direction,
    sequence,
    students,
    subject,
)
from tests.grades.workflow_helpers import publish_all


@pytest.fixture
def school(db):
    """École dont l'offre comprend l'espace parent."""
    return SchoolFactory(plan="STANDARD")


@pytest.fixture
def child(students):  # noqa: F811
    return students[0]


@pytest.fixture
def parent_user(child):
    return make_parent(child)


@pytest.fixture
def parent(auth_client, parent_user):  # noqa: F811
    """Client du parent d'Abena."""
    return auth_client(parent_user)


@pytest.fixture
def other_parent(auth_client, students):  # noqa: F811
    """Parent de Biyong, dans la même classe."""
    return auth_client(make_parent(students[1]))


@pytest.fixture
def teacher(auth_client, subject):  # noqa: F811
    return auth_client(subject.teacher.user)


@pytest.fixture
def published(direction, classroom, sequence, complete):  # noqa: F811
    """Classe publiée : Abena et Fotso ont 12, Biyong 15."""
    publish_all(direction, classroom, sequence)
    return complete
