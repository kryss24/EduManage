"""Raccourcis des tests des cartes."""

import uuid

from apps.badges.models import PupilCard
from tests.attendance.attendance_helpers import MONDAY, absent, late, refused, rules
from tests.checkins.checkin_helpers import at

__all__ = ["MONDAY", "absent", "at", "late", "refused", "rules"]
ROLL_CALLS = "/api/attendance/roll-calls/"


def print_cards(client, classroom, students=()):
    data = {"classroom": str(classroom.pk)}
    response = client.post("/api/student-cards/print/", data, format="json")
    assert response.status_code == 200, response.content
    return [
        PupilCard.objects.get(student=student, replaced_at__isnull=True).code
        for student in students
    ]


def card(client, student):
    response = client.get(f"/api/badges/students/{student.pk}/")
    assert response.status_code == 200, response.content
    return response.json()


def replace(client, student, remark="Perdue dans le bus"):
    data = {"remark": remark}
    return client.post(f"/api/badges/students/{student.pk}/replace/", data, format="json")


def scan_of(code, hour="07:32", day=MONDAY):
    return {"code": code, "at": at(hour, day).isoformat()}


def phone_time(hour, sent, day=MONDAY, sent_day=None):
    return {"at": at(hour, day).isoformat(), "sent_at": at(sent, sent_day or day).isoformat()}


def close(client, classroom, *marks, key=None, start="07:30", day=MONDAY, **fields):
    data = {
        "classroom": str(classroom.pk),
        "date": str(day),
        "start_time": start,
        "marks": marks,
        **fields,
    }
    headers = {"Idempotency-Key": str(key or uuid.uuid4())}
    return client.post(ROLL_CALLS, data, format="json", headers=headers)


def pupils(response, code=201):
    assert response.status_code == code, response.content
    return {row["last_name"]: row for row in response.json()["pupils"]}


def sheet(client, classroom, start="07:30", day=MONDAY):
    params = {"classroom": str(classroom.pk), "date": str(day), "start_time": start}
    return client.get(f"{ROLL_CALLS}sheet/", params)
