"""Une journée de deux heures et une salle, réglées par la direction."""

import pytest

from tests.grades.conftest import auth_client, classroom, direction, subject  # noqa: F401

from .schedule_helpers import add_period, configure


@pytest.fixture
def first(direction):  # noqa: F811
    return add_period(direction, "1re heure", "07:30", "08:30")


@pytest.fixture
def second(direction):  # noqa: F811
    return add_period(direction, "2e heure", "08:30", "09:30")


@pytest.fixture
def room(direction):  # noqa: F811
    return configure(direction, rooms=[{"name": "Salle 6"}]).json()["rooms"][0]["id"]
