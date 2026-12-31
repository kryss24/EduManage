"""Lundi 7 septembre 2026, 7 h 25 : une classe de trois élèves, offre Standard."""

import datetime

import pytest
from rest_framework_simplejwt.tokens import AccessToken

from tests.checkins.conftest import (  # noqa: F401
    auth_client,
    classroom,
    clock,
    direction,
    lessons,
    rooms,
    school,
    sequence,
    students,
    subject,
    teacher,
)

from .badge_helpers import print_cards


@pytest.fixture(autouse=True)
def long_session(clock, monkeypatch):  # noqa: F811
    """Un envoi fait plusieurs jours après, sans se reconnecter."""
    monkeypatch.setattr(AccessToken, "lifetime", datetime.timedelta(days=60))


@pytest.fixture
def cards(direction, classroom, students, lessons):  # noqa: F811
    """`[code de chaque élève]`, dans l'ordre de l'appel."""
    return print_cards(direction, classroom, students)
