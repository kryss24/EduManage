"""Éditeur du site : lu par tous, rempli par EduManage."""

import pytest

from apps.core.models import AuditLog
from apps.platform.models import Publisher
from tests.factories import SuperAdminFactory, UserFactory

pytestmark = pytest.mark.django_db
URL = "/api/publisher/"


def test_empty_and_public_even_with_an_expired_session(api_client):
    api_client.credentials(HTTP_AUTHORIZATION="Bearer perime")
    response = api_client.get(URL)
    assert response.status_code == 200
    body = response.json()
    assert body["name"] == "" and body["updated_at"] is None and len(body) == 12
    assert not Publisher.objects.exists()


def test_filled_in_several_times(auth_client):
    client = auth_client(SuperAdminFactory())
    client.patch(URL, {"name": "  EduManage SARL "}, format="json")
    response = client.patch(URL, {"city": "Douala"}, format="json")
    assert response.status_code == 200
    body = response.json()
    assert (body["name"], body["city"], body["country"]) == ("EduManage SARL", "Douala", "")
    assert body["updated_at"] is not None
    assert Publisher.objects.count() == 1
    logs = AuditLog.objects.filter(action="update_publisher").order_by("created_at")
    assert [log.metadata for log in logs] == [{"fields": ["name"]}, {"fields": ["city"]}]


@pytest.mark.parametrize(
    "data", [{"contact_email": "pas-une-adresse"}, {"phone": "abc"}, {"name": "x" * 151}]
)
def test_invalid_values_are_refused(auth_client, data):
    response = auth_client(SuperAdminFactory()).patch(URL, data, format="json")
    assert response.status_code == 400 and set(response.json()) == set(data)


def test_nobody_else_can_change_it(auth_client, api_client):
    assert api_client.patch(URL, {"name": "x"}, format="json").status_code == 401
    client = auth_client(UserFactory())
    assert client.patch(URL, {"name": "x"}, format="json").status_code == 403
