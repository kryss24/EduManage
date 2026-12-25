import datetime

import pytest

from tests.factories import TeacherFactory, UserFactory

from .payment_helpers import make_paying_class


@pytest.fixture
def paying(school):
    """Tranches et élève d'une classe dont la pension est de 150 000 F."""
    installments, students = make_paying_class(school)
    return installments, students[0]


@pytest.fixture
def cashier(auth_client, school):
    return auth_client(UserFactory(school=school, role="CASHIER", first_name="Paul", last_name="B"))


@pytest.fixture
def direction(auth_client, school):
    return auth_client(UserFactory(school=school, first_name="Ada", last_name="N"))


@pytest.fixture
def teacher(school):
    """Enseignant avec un compte et 150 000 F de salaire mensuel."""
    return TeacherFactory(
        school=school,
        user=UserFactory(school=school, role="TEACHER"),
        first_name="Carine",
        last_name="Fotso",
        email="carine@ecole.test",
        monthly_salary=150_000,
    )


@pytest.fixture
def december(monkeypatch):
    """1er décembre 2026, 11 h à Douala. `december["now"]` se change."""
    clock = {"now": datetime.datetime(2026, 12, 1, 10, tzinfo=datetime.UTC)}
    monkeypatch.setattr("django.utils.timezone.now", lambda: clock["now"])
    return clock
