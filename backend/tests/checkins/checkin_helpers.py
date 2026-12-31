"""Raccourcis des tests du pointage."""

import datetime

from tests.attendance.attendance_helpers import MONDAY, refused, rules

__all__ = ["MONDAY", "refused", "rules"]
URL = "/api/check-ins/"
ANDROID = "Mozilla/5.0 (Linux; Android 14)"


def at(hour, day=MONDAY):
    """L'heure de Douala, une de plus que l'heure universelle."""
    local = datetime.datetime.combine(day, datetime.time.fromisoformat(hour))
    return local.replace(tzinfo=datetime.UTC) - datetime.timedelta(hours=1)


def scan(client, room):
    data = {"code": room.qr_token.hex}
    return client.post(URL, data, format="json", HTTP_USER_AGENT=ANDROID)


def scanned(client, room):
    response = scan(client, room)
    assert response.status_code == 201, response.content
    return response.json()


def arrivals(client, **params):
    response = client.get(f"{URL}arrivals/", params)
    assert response.status_code == 200, response.content
    return response.json()


def note(client, teacher, start="07:30", day=MONDAY, reason="Téléphone déchargé", **fields):
    data = {"teacher": str(teacher.pk), "date": str(day), "start_time": start, "reason": reason}
    return client.post(f"{URL}arrivals/", {**data, **fields}, format="json")
