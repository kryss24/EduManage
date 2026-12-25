"""Socle des tests de la validation des notes."""

from decimal import Decimal

from .grade_helpers import make_grade

WORKFLOW = "/api/grades/workflow/"
CARDS = "/api/report-cards/"


def target(classroom, sequence):
    return {"classroom": str(classroom.id), "sequence": str(sequence.id)}


def act(client, action, classroom, sequence, **fields):
    data = {**target(classroom, sequence), **fields}
    return client.post(f"{WORKFLOW}{action}/", data, format="json")


def submit(client, classroom, sequence):
    return act(client, "submit", classroom, sequence)


def validate(client, classroom, sequence):
    return act(client, "validate", classroom, sequence)


def send_back(client, classroom, sequence, comment="Vérifier les notes"):
    return act(client, "return", classroom, sequence, comment=comment)


def publish(client, classroom, sequence, confirm=True):
    return act(client, "publish", classroom, sequence, confirm_irreversible=confirm)


def publish_all(client, classroom, sequence):
    for step in (submit, validate, publish):
        response = step(client, classroom, sequence)
        assert response.status_code == 200, response.json()
    return response.json()


def grade_class(subject, sequence, students, *values):
    for student, value in zip(students, values, strict=True):
        make_grade(student, subject, sequence, Decimal(value))
