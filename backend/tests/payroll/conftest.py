"""Lundi 7 septembre 2026, école en Premium : l'enseignant est vacataire à 1 500 F de l'heure.

Deux cours d'une heure le matin, un l'après-midi, chaque lundi.
"""

import pytest

from apps.academics.models import Teacher
from tests.checks.conftest import (  # noqa: F401
    auth_client,
    cards,
    classroom,
    clock,
    commit,
    direction,
    lessons,
    long_session,
    premium,
    rooms,
    school,
    sequence,
    students,
    subject,
    teacher,
)
from tests.factories import UserFactory


@pytest.fixture
def hourly(premium, subject):  # noqa: F811
    Teacher.objects.filter(pk=subject.teacher_id).update(contract_type="HOURLY", hourly_rate=1500)
    subject.teacher.refresh_from_db()
    return subject.teacher


@pytest.fixture
def permanent(premium, subject):  # noqa: F811
    Teacher.objects.filter(pk=subject.teacher_id).update(monthly_salary=90_000)
    subject.teacher.refresh_from_db()
    return subject.teacher


@pytest.fixture
def cashier(auth_client, school, clock):  # noqa: F811
    return auth_client(UserFactory(school=school, role="CASHIER"))
