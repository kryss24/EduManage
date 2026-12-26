"""Grille saisie hors connexion : lots rejoués et conflits signalés par ligne."""

import datetime
import uuid
from decimal import Decimal

import pytest
import time_machine
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.core.models import AuditLog, IdempotencyRecord
from apps.grades.models import ClassroomSequence, Grade
from tests.academics.student_helpers import make_student
from tests.factories import UserFactory
from tests.finance.test_payment_concurrency import run_together

from .grade_helpers import GRID, line, make_grade, read, stored

pytestmark = pytest.mark.django_db


def offline_line(student, value, base=None):
    return {**line(student, value), "base_updated_at": base}


def send(client, subject, sequence, lines, key=None, **fields):
    data = {
        "subject": str(subject.id),
        "sequence": str(sequence.id),
        "detect_conflicts": True,
        "grades": lines,
        **fields,
    }
    headers = {"Idempotency-Key": str(key or uuid.uuid4())}
    return client.put(GRID, data, format="json", headers=headers)


def versions(client, subject, sequence):
    """`updated_at` de chaque élève, comme l'appareil les a reçus."""
    rows = read(client, subject, sequence).json()["rows"]
    return {row["student"]: row["updated_at"] for row in rows}


def lock(subject, sequence, status="SUBMITTED"):
    return ClassroomSequence.objects.create(
        school=subject.school, classroom=subject.classroom, sequence=sequence, status=status
    )


def client_for(user):
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {AccessToken.for_user(user)}")
    return client


def test_replayed_batch_returns_the_first_answer(direction, subject, sequence, students):
    key, lines = uuid.uuid4(), [offline_line(students[0], 12), offline_line(students[1], 30)]
    first = send(direction, subject, sequence, lines, key)
    assert first.status_code == 200
    # Quelqu'un corrige la note : le rejeu ne doit pas l'écraser.
    Grade.objects.update(value=Decimal("8"))
    replayed = send(direction, subject, sequence, lines, key)
    assert (replayed.status_code, replayed.json()) == (200, first.json())
    assert stored(students[0], subject) == 8
    assert AuditLog.objects.filter(action="save_grades").count() == 1


def test_accepted_batch_still_answers_after_a_submission(direction, subject, sequence, students):
    key, lines = uuid.uuid4(), [offline_line(students[0], 12)]
    first = send(direction, subject, sequence, lines, key).json()
    lock(subject, sequence)
    assert send(direction, subject, sequence, lines, key).json() == first


def test_key_is_kept_two_days(school, subject, sequence, students):
    key, lines = uuid.uuid4(), [offline_line(students[0], 12)]
    # Un jeton neuf à chaque envoi : il expire en dix minutes.
    user = UserFactory(school=school)
    start = timezone.now()
    with time_machine.travel(start, tick=False):
        first = send(client_for(user), subject, sequence, lines, key).json()
    with time_machine.travel(start + datetime.timedelta(hours=47), tick=False):
        assert send(client_for(user), subject, sequence, lines, key).json() == first
        assert IdempotencyRecord.objects.count() == 1


def test_key_cannot_serve_another_batch(direction, subject, sequence, students):
    key = uuid.uuid4()
    send(direction, subject, sequence, [offline_line(students[0], 12)], key)
    refused = send(direction, subject, sequence, [offline_line(students[0], 13)], key)
    assert (refused.status_code, refused.json()["code"]) == (409, "idempotency_key_reused")
    assert stored(students[0], subject) == 12


def test_offline_batch_needs_a_key(direction, subject, sequence, students):
    data = {
        "subject": str(subject.id),
        "sequence": str(sequence.id),
        "detect_conflicts": True,
        "grades": [offline_line(students[0], 12)],
    }
    assert direction.put(GRID, data, format="json").status_code == 400
    assert not Grade.objects.exists()


def test_key_also_protects_an_ordinary_grid(direction, subject, sequence, students):
    key, lines = uuid.uuid4(), [line(students[0], 12)]
    first = send(direction, subject, sequence, lines, key, detect_conflicts=False)
    Grade.objects.update(value=Decimal("8"))
    again = send(direction, subject, sequence, lines, key, detect_conflicts=False)
    assert again.json() == first.json() and stored(students[0], subject) == 8


def test_only_changed_lines_conflict(direction, subject, sequence, students):
    changed, erased, untouched = students
    for student in students:
        make_grade(student, subject, sequence, Decimal("10"))
    created = make_student(subject.classroom, last_name="Zang")
    known = versions(direction, subject, sequence)
    later = timezone.now()
    Grade.objects.filter(student=changed).update(value=Decimal("6"), updated_at=later)
    Grade.objects.filter(student=erased).delete()
    make_grade(created, subject, sequence, Decimal("9"))
    lines = [offline_line(s, 15, known[str(s.id)]) for s in (*students, created)]
    body = send(direction, subject, sequence, lines).json()

    results = [(r["status"], r.get("code"), r.get("server_value")) for r in body["results"]]
    assert results == [
        ("conflict", "newer_value", 6),
        ("conflict", "newer_value", None),
        ("saved", None, None),
        ("conflict", "newer_value", 9),
    ]
    assert body["results"][1]["server_updated_at"] is None
    assert body["results"][0]["value"] == 15
    assert (body["saved_count"], body["error_count"]) == (1, 3)
    values = [stored(s, subject) for s in (*students, created)]
    assert values == [6, None, 15, 9]
    audit = AuditLog.objects.get(action="save_grades").metadata
    assert (audit["updated"], audit["errors"], audit["conflicts"]) == (1, 0, 3)

    # « Garder ma note » : la version du serveur devient la version connue.
    keep = offline_line(changed, 15, body["results"][0]["server_updated_at"])
    assert send(direction, subject, sequence, [keep]).json()["saved_count"] == 1
    assert stored(changed, subject) == 15


def test_same_value_on_both_sides_is_not_a_conflict(direction, subject, sequence, students):
    make_grade(students[0], subject, sequence, Decimal("12"))
    old = "2026-01-01T00:00:00Z"
    lines = [offline_line(students[0], 12, old), offline_line(students[1], None, old)]
    body = send(direction, subject, sequence, lines).json()
    assert [r["status"] for r in body["results"]] == ["saved", "saved"]


def test_erasing_a_newer_grade_is_a_conflict(direction, subject, sequence, students):
    make_grade(students[0], subject, sequence, Decimal("12"))
    old = "2026-01-01T00:00:00Z"
    body = send(direction, subject, sequence, [offline_line(students[0], None, old)]).json()
    assert body["results"][0]["code"] == "newer_value"
    assert stored(students[0], subject) == 12


@pytest.mark.parametrize("status", ["SUBMITTED", "VALIDATED"])
def test_locked_sequence_is_reported_line_by_line(direction, subject, sequence, students, status):
    make_grade(students[0], subject, sequence, Decimal("10"))
    lock(subject, sequence, status)
    lines = [offline_line(students[0], 15), offline_line(students[1], 11)]
    response = send(direction, subject, sequence, lines)
    assert response.status_code == 200
    results = [(r["status"], r["code"], r["server_value"]) for r in response.json()["results"]]
    assert results == [
        ("conflict", "sequence_locked", 10),
        ("conflict", "sequence_locked", None),
    ]
    assert (stored(students[0], subject), Grade.objects.count()) == (10, 1)
    # Rien n'a été saisi : le fil d'activités ne doit pas dire le contraire.
    assert not AuditLog.objects.filter(action="save_grades").exists()


def test_archived_year_still_refuses_the_batch(direction, subject, sequence, students):
    year = subject.classroom.academic_year
    type(year).objects.filter(pk=year.pk).update(is_active=False, is_archived=True)
    refused = send(direction, subject, sequence, [offline_line(students[0], 12)])
    assert (refused.status_code, refused.json()["code"]) == (409, "year_archived")


def test_malformed_version_is_refused(direction, subject, sequence, students):
    lines = [offline_line(students[0], 12, "hier")]
    assert send(direction, subject, sequence, lines).status_code == 400


def test_two_devices_of_the_same_teacher(direction, subject, sequence, students):
    """Même point de départ : le second appareil ne peut pas écraser le premier."""
    phone, laptop = (client_for(subject.teacher.user) for _ in range(2))
    known = versions(phone, subject, sequence)[str(students[0].id)]
    first = send(phone, subject, sequence, [offline_line(students[0], 12, known)])
    second = send(laptop, subject, sequence, [offline_line(students[0], 16, known)])
    assert first.json()["results"][0]["status"] == "saved"
    result = second.json()["results"][0]
    assert (result["code"], result["server_value"]) == ("newer_value", 12)
    assert result["server_updated_at"] == first.json()["results"][0]["updated_at"]


def test_browser_may_send_the_key(api_client):
    """Sans cet en-tête autorisé, le navigateur bloque la requête avant l'envoi."""
    response = api_client.options(
        GRID,
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "PUT",
            "Access-Control-Request-Headers": "idempotency-key",
        },
    )
    assert "idempotency-key" in response.headers["Access-Control-Allow-Headers"]


@pytest.mark.django_db(transaction=True)
def test_simultaneous_batches_never_lose_a_grade(subject, sequence, students):
    """Le même lot deux fois, plus un autre appareil : une écriture, un conflit."""
    user, key = subject.teacher.user, uuid.uuid4()
    calls = [
        lambda: send(client_for(user), subject, sequence, [offline_line(students[0], 12)], key),
        lambda: send(client_for(user), subject, sequence, [offline_line(students[0], 12)], key),
        lambda: send(client_for(user), subject, sequence, [offline_line(students[0], 16)]),
    ]
    first, replay, other = (response.json() for response in run_together(*calls))
    assert first == replay
    statuses = {first["results"][0]["status"], other["results"][0]["status"]}
    assert statuses == {"saved", "conflict"}
    winner = 12 if first["results"][0]["status"] == "saved" else 16
    assert stored(students[0], subject) == winner
    assert Grade.objects.count() == 1
