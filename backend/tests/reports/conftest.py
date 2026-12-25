import pytest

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
def published(direction, classroom, sequence, complete):  # noqa: F811
    """Classe publiée : Abena et Fotso ont 12, Biyong 15."""
    publish_all(direction, classroom, sequence)
    return complete


@pytest.fixture
def teacher(auth_client, subject):  # noqa: F811
    """Enseignant de la classe."""
    return auth_client(subject.teacher.user)
