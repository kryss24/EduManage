import pytest

from tests.factories import UserFactory

from .payment_helpers import make_paying_class


@pytest.fixture
def paying(school):
    """Tranches et élève d'une classe dont la pension est de 150 000 F."""
    installments, students = make_paying_class(school)
    return installments, students[0]


@pytest.fixture
def cashier(auth_client, school):
    return auth_client(UserFactory(school=school, role="CASHIER", first_name="Paul", last_name="B"))
