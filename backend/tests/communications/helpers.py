"""Adresses et raccourcis des tests de l'espace parent."""

from apps.tenants.models import SchoolSettings

CHILDREN = "/api/parent/children/"
NOTIFICATIONS = "/api/parent/notifications/"
UNREAD = f"{NOTIFICATIONS}unread-count/"
MESSAGES = "/api/parent/support-requests/"
PROFILE = "/api/parent/profile/"
SUPPORT = "/api/support-requests/"
NOTICES = "/api/school-notices/"


def set_settings(school, **values):
    SchoolSettings.objects.update_or_create(school=school, defaults=values)


def of_child(client, student, page, **params):
    return client.get(f"{CHILDREN}{student.id}/{page}/", params)


def ask(client, **fields):
    data = {"subject": "Horaires", "description": "À quelle heure finit la classe ?", **fields}
    return client.post(MESSAGES, data, format="json")


def write(client, **fields):
    return client.post(NOTICES, {"message": "Apportez le livre.", **fields}, format="json")


def review(client, notice, action, **fields):
    data = {"updated_at": notice["updated_at"], **fields}
    return client.post(f"{NOTICES}{notice['id']}/{action}/", data, format="json")


def listed(client, url=NOTICES, **params):
    response = client.get(url, params)
    assert response.status_code == 200, response.json()
    return [item["id"] for item in response.json()["results"]]
