"""Lundi 7 septembre 2026, école en Premium : trois élèves, pointage actif."""

import pytest

from apps.tenants.models import School
from tests.badges.conftest import (  # noqa: F401
    auth_client,
    cards,
    classroom,
    clock,
    direction,
    lessons,
    long_session,
    rooms,
    school,
    sequence,
    students,
    subject,
    teacher,
)


@pytest.fixture
def premium(lessons, school):  # noqa: F811
    School.objects.filter(pk=school.pk).update(plan="PREMIUM")
    school.refresh_from_db()
    return school


@pytest.fixture
def commit(django_capture_on_commit_callbacks):
    return lambda: django_capture_on_commit_callbacks(execute=True)
