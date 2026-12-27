"""Droits et isolation des tableaux de bord."""

import json

import pytest
from rest_framework.test import APIClient

from tests.factories import SuperAdminFactory, UserFactory
from tests.finance.payment_helpers import SUMMARY

pytestmark = pytest.mark.django_db

ADMIN = "/api/dashboards/admin/"
ACTIVITIES = "/api/dashboards/activities/"
TEACHER = "/api/dashboards/teacher/"


@pytest.mark.parametrize(
    ("role", "admin", "activities", "teacher"),
    [
        ("SCHOOL_ADMIN", 200, 200, 403),
        ("TEACHER", 403, 403, 200),
        ("CASHIER", 403, 403, 403),
        ("PARENT", 403, 403, 403),
    ],
)
def test_access_by_role(auth_client, school, role, admin, activities, teacher):
    client = auth_client(UserFactory(school=school, role=role))
    # L'en-tête n'a d'effet que pour un super administrateur.
    found = [client.get(url).status_code for url in (ADMIN, ACTIVITIES, TEACHER)]
    assert found == [admin, activities, teacher]


def test_cashier_keeps_the_financial_summary(cashier):
    assert cashier.get(SUMMARY).status_code == 200


def test_anonymous_and_super_admin(auth_client, school, scene):
    assert {APIClient().get(url).status_code for url in (ADMIN, ACTIVITIES, TEACHER)} == {401}
    client = auth_client(SuperAdminFactory())
    headers = {"X-School-Id": str(school.id)}
    assert client.get(ADMIN).status_code == 400
    assert client.get(ADMIN, headers=headers).json()["students_count"] == 4
    assert client.get(TEACHER, headers=headers).status_code == 403


@pytest.mark.parametrize("method", ["post", "put", "patch", "delete"])
def test_read_only(direction, method):
    assert getattr(direction, method)(ADMIN).status_code == 405


@pytest.mark.usefixtures("enforced")
def test_schools_never_mix(auth_client, scene, school, other_school):
    """Même en demandant l'autre école, on ne voit que la sienne."""
    header = {"X-School-Id": str(school.id)}
    teacher = auth_client(UserFactory(school=other_school, role="TEACHER"))
    # L'enseignant choisit parmi ses écoles : une autre n'existe pas pour lui.
    assert teacher.get(TEACHER, headers=header).status_code == 404
    for role, url, headers in [
        ("SCHOOL_ADMIN", ADMIN, header),
        ("SCHOOL_ADMIN", ACTIVITIES, header),
        ("TEACHER", TEACHER, {}),
    ]:
        client = auth_client(UserFactory(school=other_school, role=role))
        response = client.get(url, headers=headers)
        text = json.dumps(response.json())
        assert response.status_code == 200
        for hidden in (scene.year.id, scene.first.id, scene.maths.id, "CP1"):
            assert str(hidden) not in text
