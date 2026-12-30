"""Raccourcis des tests des présences."""

import datetime
import io

from PIL import Image

URL = "/api/attendance/"
MONDAY = datetime.date(2026, 9, 7)


def rules(client, **fields):
    response = client.patch("/api/school-settings/", fields, format="json")
    assert response.status_code == 200, response.content


def absent(student):
    return {"student": str(student.pk), "status": "ABSENT"}


def late(student, minutes):
    return {"student": str(student.pk), "status": "LATE", "late_minutes": minutes}


def present(student):
    return {"student": str(student.pk), "status": "PRESENT"}


def call(client, classroom, *marks, start="07:30", day=MONDAY):
    data = {"classroom": str(classroom.pk), "date": str(day), "start_time": start, "marks": marks}
    return client.post(f"{URL}roll-calls/", data, format="json")


def done(client, classroom, *marks, **when):
    response = call(client, classroom, *marks, **when)
    assert response.status_code == 201, response.content
    return response.json()["slot"]["id"]


def correct(client, pk, *marks, reason="Erreur de saisie"):
    data = {"reason": reason, "marks": marks}
    return client.post(f"{URL}roll-calls/{pk}/correct/", data, format="json")


def reason_data(start=MONDAY, end=None, **fields):
    return {"start_date": str(start), "end_date": str(end or start), "reason": "Fièvre", **fields}


def justify(client, student, **fields):
    data = reason_data(student=str(student.pk), **fields)
    return client.post(f"{URL}justifications/", data, format="multipart")


def decide(client, pk, accepted, answer=""):
    data = {"accepted": accepted, "answer": answer}
    return client.post(f"{URL}justifications/{pk}/decide/", data, format="json")


def absences(client, **params):
    return client.get(f"{URL}absences/", params).json()["results"]


def photo(name="certificat.jpg"):
    output = io.BytesIO()
    Image.new("RGB", (2400, 1800), "white").save(output, "JPEG")
    output.seek(0)
    output.name = name
    return output


def refused(response, code, status=409):
    assert (response.status_code, response.json()["code"]) == (status, code), response.content
