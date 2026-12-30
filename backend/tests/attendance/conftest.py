"""Lundi 7 septembre 2026, 9 h à l'école : deux cours le matin, un l'après-midi."""

import datetime

import pytest
import time_machine

from tests.communications.conftest import (  # noqa: F401
    auth_client,
    child,
    classroom,
    direction,
    parent,
    parent_user,
    school,
    sequence,
    students,
    subject,
    teacher,
)
from tests.scheduling.schedule_helpers import add_period, place

from .attendance_helpers import MONDAY


@pytest.fixture(autouse=True)
def nine_o_clock():
    moment = datetime.datetime.combine(MONDAY, datetime.time(8), tzinfo=datetime.UTC)
    with time_machine.travel(moment) as clock:
        yield clock


@pytest.fixture
def lessons(nine_o_clock, direction, subject):  # noqa: F811
    hours = [("H1", "07:30", "08:30"), ("H2", "08:30", "09:30"), ("H5", "13:00", "14:00")]
    for name, start, end in hours:
        response = place(direction, subject, add_period(direction, name, start, end))
        assert response.status_code == 201, response.content
