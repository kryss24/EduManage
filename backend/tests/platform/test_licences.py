"""Composition des licences par le super administrateur."""

import re
from pathlib import Path

import pytest

from apps.platform.models import Licence
from apps.platform.modules import COMING_SOON, Module
from apps.tenants.models import School
from tests.factories import SuperAdminFactory, UserFactory

pytestmark = pytest.mark.django_db
URL = "/api/licences/"
FRONTEND = Path(__file__).parents[3] / "frontend/src/config/modules.ts"


@pytest.fixture
def client(auth_client):
    Licence.objects.all().delete()
    return auth_client(SuperAdminFactory())


def create(client, name, **data):
    response = client.post(URL, {"name": name, **data}, format="json")
    assert response.status_code == 201, response.content
    return response.json()


def change(client, licence, **data):
    return client.patch(f"{URL}{licence['id']}/", data, format="json")


def test_first_licences_follow_the_three_plans(auth_client):
    rows = auth_client(SuperAdminFactory()).get(URL).json()
    assert [row["name"] for row in rows] == ["Starter", "Standard", "Premium"]
    assert rows[1]["includes"] == [rows[0]["id"]] and rows[2]["includes"] == [rows[1]["id"]]


def test_create_change_and_delete(client):
    base = create(client, "Base", modules=["students", "grades", "students"])
    assert base["modules"] == ["students", "grades"]
    full = create(client, "Complète", includes=[base["id"]])
    response = change(client, full, modules=["salaries"])
    assert response.json()["modules"] == ["salaries"]
    assert response.json()["includes"] == [base["id"]]  # absent : inchangé
    assert client.delete(f"{URL}{base['id']}/").json()["code"] == "licence_included"
    assert change(client, full, includes=[]).status_code == 200
    assert client.delete(f"{URL}{base['id']}/").status_code == 204
    assert [row["name"] for row in client.get(URL).json()] == ["Complète"]


def test_licences_never_contain_each_other(client):
    a = create(client, "A")
    b = create(client, "B", includes=[a["id"]])
    c = create(client, "C", includes=[b["id"]])
    for wanted in (a, b, c):
        response = change(client, a, includes=[wanted["id"]])
        assert response.status_code == 409 and response.json()["code"] == "licence_cycle"
    assert Licence.objects.get(pk=a["id"]).includes.count() == 0


@pytest.mark.parametrize(
    ("data", "field"),
    [
        ({"name": " base "}, "name"),
        ({"name": ""}, "name"),
        ({"name": "x" * 61}, "name"),
        ({"name": "Autre", "modules": ["inconnu"]}, "modules"),
        ({"name": "Autre", "includes": ["3f2504e0-4f89-41d3-9a0c-0305e82c3301"]}, "includes"),
    ],
)
def test_refusals_name_the_field(client, data, field):
    create(client, "Base")
    response = client.post(URL, data, format="json")
    assert response.status_code == 400 and set(response.json()) == {field}


def test_only_for_edumanage_and_without_effect_on_schools(auth_client, school):
    assert auth_client(UserFactory(school=school)).get(URL).status_code == 403
    assert School.objects.get(pk=school.pk).plan == School.Plan.STARTER


@pytest.mark.skipif(not FRONTEND.exists(), reason="Image Docker : sans le frontend")
def test_same_modules_as_the_frontend():
    found = re.findall(r"key: '(\w+)'[^}]*?(soon: true)? \}", FRONTEND.read_text(encoding="utf-8"))
    assert [key for key, _ in found] == Module.values
    assert {key for key, soon in found if soon} == COMING_SOON
