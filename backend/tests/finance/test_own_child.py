"""Personne n'encaisse à la caisse pour son propre enfant."""

import uuid

import pytest

from apps.finance.models import Payment
from tests.communications.post_helpers import at, give
from tests.communications.schools_helpers import client_of
from tests.factories import UserFactory

from .payment_helpers import URL, body, make_parent, make_paying_class, pay

pytestmark = pytest.mark.django_db


@pytest.fixture
def family(school):
    installments, (child, classmate) = make_paying_class(school, students=2)
    user = make_parent(child)
    give(user, school, "CASHIER", "SCHOOL_ADMIN")
    return user, installments[0], child, classmate


def send(client, role, student, installment, key=None):
    headers = {**at(role, student.school), "Idempotency-Key": str(key or uuid.uuid4())}
    return client.post(URL, body(student, installment), format="json", headers=headers)


def reserved(client, role, student):
    path = f"{URL}students/{student.pk}/status/"
    return client.get(path, headers=at(role, student.school)).json()["reserved_to_direction"]


def test_the_cashier_cannot_collect_for_their_own_child(family):
    user, installment, child, classmate = family
    client = client_of(user)
    key = uuid.uuid4()
    assert send(client, "CASHIER", classmate, installment, key).status_code == 201
    # La règle passe avant l'idempotence : la même clé ne la contourne pas.
    for used in (key, None):
        refused = send(client, "CASHIER", child, installment, used)
        assert (refused.status_code, refused.json()["code"]) == (403, "own_child_payment")
    assert Payment.objects.count() == 1
    assert reserved(client, "CASHIER", child) is True
    assert reserved(client, "CASHIER", classmate) is False


def test_the_direction_collects_instead(family, school):
    user, installment, child, _ = family
    client = client_of(user)
    assert reserved(client, "SCHOOL_ADMIN", child) is False
    assert reserved(client, "PARENT", child) is False
    assert send(client, "SCHOOL_ADMIN", child, installment).status_code == 201
    colleague = client_of(UserFactory(school=school, role="CASHIER"))
    assert pay(colleague, child, installment).status_code == 201


def test_a_child_in_another_school_changes_nothing(family, other_school):
    installments, (stranger,) = make_paying_class(other_school)
    user = family[0]
    give(user, other_school, "CASHIER")
    client = client_of(user)
    assert send(client, "CASHIER", stranger, installments[0]).status_code == 201
