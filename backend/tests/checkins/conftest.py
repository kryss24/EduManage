"""Lundi 7 septembre 2026, 7 h 25 : deux cours le matin en salle 1, un l'après-midi."""

import datetime

import pytest
import time_machine
from rest_framework_simplejwt.tokens import AccessToken

from apps.scheduling.models import Room
from apps.tenants.models import School
from tests.communications.conftest import (  # noqa: F401
    auth_client,
    classroom,
    direction,
    school,
    sequence,
    students,
    subject,
    teacher,
)
from tests.scheduling.schedule_helpers import add_period, place

from .checkin_helpers import at, rules


@pytest.fixture(autouse=True)
def clock(monkeypatch):
    """Connexions faites à 7 h, valables toute la journée simulée."""
    monkeypatch.setattr(AccessToken, "lifetime", datetime.timedelta(days=2))
    with time_machine.travel(at("07:00"), tick=False) as traveller:
        yield traveller


@pytest.fixture
def rooms(school):  # noqa: F811
    return [Room.objects.create(school=school, name=f"Salle {number}") for number in (1, 2)]


@pytest.fixture
def lessons(clock, school, direction, subject, rooms):  # noqa: F811
    school.plan = School.Plan.STANDARD
    school.save()
    hours = [("H1", "07:30", "08:30"), ("H2", "08:30", "09:30"), ("H5", "13:00", "14:00")]
    for name, start, end in hours:
        period = add_period(direction, name, start, end)
        response = place(direction, subject, period, room=str(rooms[0].pk))
        assert response.status_code == 201, response.content
    rules(direction, check_in_enabled=True)
    clock.move_to(at("07:25"))
