"""Justifier une absence : la direction écrit, le parent propose."""

import datetime

import pytest

from apps.communications.models import Notification
from apps.core.models import AuditLog
from tests.finance.payment_helpers import make_parent

from .attendance_helpers import (
    MONDAY,
    URL,
    absences,
    absent,
    decide,
    done,
    justify,
    late,
    photo,
    reason_data,
    refused,
)

pytestmark = pytest.mark.django_db


@pytest.fixture
def missing(teacher, classroom, child, lessons):
    done(teacher, classroom, absent(child))


def child_url(child, page):
    return f"/api/parent/children/{child.pk}/{page}/"


def send(client, child, **fields):
    return client.post(child_url(child, "absence-reasons"), reason_data(**fields), "multipart")


def state(client):
    (row,) = absences(client)
    return row["state"], row["reason"]


def test_the_direction_justifies(direction, child, missing):
    assert state(direction) == ("TO_JUSTIFY", None)
    response = justify(direction, child, end=MONDAY + datetime.timedelta(days=2))
    assert response.status_code == 201, response.content
    assert state(direction) == ("ACCEPTED", "Fièvre")


def test_only_the_direction_justifies(teacher, child, missing):
    assert justify(teacher, child).status_code == 403
    assert teacher.get(f"{URL}absences/").status_code == 403


def test_a_reason_needs_an_absence(direction, child, missing):
    assert justify(direction, child, start=datetime.date(2026, 9, 20)).status_code == 400
    before = MONDAY - datetime.timedelta(days=1)
    assert justify(direction, child, end=before).status_code == 400


def test_a_parent_proposes_and_the_school_answers(direction, parent, child, missing):
    response = send(parent, child)
    assert (response.status_code, response.json()["status"]) == (201, "PENDING")
    assert state(direction)[0] == "PENDING"
    refused(send(parent, child), "justification_pending")

    pk = response.json()["id"]
    assert decide(direction, pk, False, "Certificat demandé").status_code == 200
    page = parent.get(child_url(child, "attendance")).json()
    assert page["reasons"][0]["answer"] == "Certificat demandé"
    assert page["absences"][0]["state"] == "REFUSED"

    refused(decide(direction, pk, False), "already_decided")
    assert decide(direction, pk, True).status_code == 200
    assert state(direction) == ("ACCEPTED", "Fièvre")


def test_the_parent_is_told_without_any_detail(direction, parent, child, missing):
    pk = send(parent, child).json()["id"]
    decide(direction, pk, False, "Certificat demandé")
    rows = Notification.objects.values_list("title", "message")
    text = " ".join(f"{title} {message}" for title, message in rows)
    assert child.first_name in text
    assert "Fièvre" not in text and "Certificat" not in text


def test_the_reason_never_reaches_the_audit_log(direction, child, missing):
    justify(direction, child)
    log = AuditLog.objects.get(action="create_justification")
    assert "Fièvre" not in str(log.metadata)


def test_a_starter_school_shows_absences_but_receives_no_reason(school, parent, child, missing):
    school.plan = "STARTER"
    school.save()
    page = parent.get(child_url(child, "attendance")).json()
    assert (len(page["absences"]), page["can_send_reason"]) == (1, False)
    refused(send(parent, child), "plan_feature_unavailable", 403)


def test_another_family_sees_nothing(auth_client, students, child, missing):
    stranger = auth_client(make_parent(students[1]))
    assert stranger.get(child_url(child, "attendance")).status_code == 404
    assert send(stranger, child).status_code == 404


def test_totals_shown_to_the_parent(teacher, parent, child, sequence, missing):
    page = parent.get(child_url(child, "attendance")).json()
    totals = page["tracked"], page["absent_minutes"], page["unjustified_minutes"]
    assert totals == (True, 120, 120)
    assert page["sequence"] == 1


def test_nothing_is_said_when_no_call_was_done(parent, child, sequence, lessons):
    page = parent.get(child_url(child, "attendance")).json()
    assert (page["tracked"], page["absences"]) == (False, [])


def test_the_proof_is_redrawn_and_kept_for_the_direction(direction, teacher, child, missing):
    created = justify(direction, child, proof=photo()).json()
    assert created["has_proof"] is True
    url = f"{URL}justifications/{created['id']}/proof/"
    response = direction.get(url)
    assert (response.status_code, response["Content-Type"]) == (200, "image/jpeg")
    assert teacher.get(url).status_code == 403


def test_a_proof_must_be_a_picture(direction, child, missing):
    fake = photo()
    fake.seek(0)
    fake.truncate()
    fake.write(b"<script>")
    fake.seek(0)
    response = justify(direction, child, proof=fake)
    assert (response.status_code, list(response.json())[0]) == (400, "proof")
    assert direction.get(f"{URL}justifications/").json()["results"] == []


def test_absences_are_filtered(direction, teacher, classroom, students, lessons):
    done(teacher, classroom, absent(students[0]), late(students[1], 15))
    assert len(absences(direction, date=str(MONDAY), classroom=str(classroom.pk))) == 2
    assert len(absences(direction, student=str(students[1].pk))) == 1
    assert absences(direction, date="2026-09-08") == []
