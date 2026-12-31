"""La direction suit les arrivées, corrige avec un motif, et gère les QR et les contrats."""

import json

import pytest

from apps.checkins.models import CheckIn, CheckInCorrection
from apps.core.models import AuditLog
from apps.tenants.models import SchoolSettings
from tests.academics.student_helpers import make_classroom
from tests.grades.grade_helpers import make_teacher

from .checkin_helpers import MONDAY, URL, arrivals, at, note, refused, rules, scanned

pytestmark = pytest.mark.django_db


def test_the_day_shows_who_is_expected_then_missing(clock, direction, subject, lessons):
    body = arrivals(direction)
    assert [(row["label"], row["state"]) for row in body["results"]] == [
        ("Matin", "WAITING"),
        ("Après-midi", "WAITING"),
    ]
    assert body["results"][0]["teacher"]["name"] == str(subject.teacher)
    clock.move_to(at("07:45"))
    assert arrivals(direction)["results"][0]["state"] == "MISSING"


def test_nothing_is_expected_before_check_in_was_turned_on(direction, lessons):
    since = SchoolSettings.objects.get()
    assert since.check_in_since == MONDAY
    since.check_in_since = MONDAY.replace(day=8)
    since.save()
    assert arrivals(direction)["results"] == []


def test_a_substitute_is_expected_instead_of_the_teacher(direction, school, rooms, lessons):
    colleague = make_teacher(make_classroom(school, name="CP2"))
    week = direction.get("/api/timetable/week/", {"room": str(rooms[0].pk)}).json()
    data = {"entry": week["lessons"][0]["entry"], "date": str(MONDAY), "kind": "REPLACED"}
    data["substitute"] = str(colleague.pk)
    assert direction.post("/api/timetable/changes/", data, format="json").status_code == 201
    starts = {row["start_time"]: row["teacher"]["name"] for row in arrivals(direction)["results"]}
    assert starts["07:30"] == str(colleague)
    assert len(starts) == 3  # l'enseignant habituel arrive pour le deuxième cours


def test_a_forgotten_arrival_is_noted_with_a_reason(clock, direction, teacher, subject, lessons):
    clock.move_to(at("09:00"))
    blank = note(direction, subject.teacher, reason=" ", status="PRESENT", arrived_at="07:30")
    assert blank.status_code == 400
    assert note(direction, subject.teacher, status="PRESENT").status_code == 400
    response = note(direction, subject.teacher, status="PRESENT", arrived_at="07:50")
    assert response.status_code == 200, response.content
    row, (change,) = response.json()["results"][0], response.json()["corrections"]
    assert (row["state"], row["late_minutes"]) == ("LATE", 20)
    assert (change["old_status"], change["new_time"]) == ("", "07:50")
    assert teacher.get(f"{URL}mine/").json()["week"][0]["noted_reason"] == "Téléphone déchargé"
    logged = AuditLog.objects.get(action="note_check_in")
    assert "déchargé" not in json.dumps(logged.metadata, ensure_ascii=False)


def test_a_scan_is_corrected_and_its_history_kept(direction, teacher, subject, rooms, lessons):
    scanned(teacher, rooms[1])
    same = note(direction, subject.teacher, status="PRESENT", arrived_at="07:25")
    refused(same, "nothing_to_correct")
    response = note(direction, subject.teacher, status="ABSENT", reason="A pointé puis est parti")
    row = response.json()["results"][0]
    assert (row["state"], row["arrived_at"], row["other_room"]) == ("ABSENT", None, None)
    history = CheckInCorrection.objects.get()
    assert (history.old_status, f"{history.old_time:%H:%M}") == ("PRESENT", "07:25")
    assert scanned(teacher, rooms[0])["next"]["state"] == "ABSENT"  # la direction l'emporte


def test_an_arrival_is_noted_neither_in_advance_nor_after_the_lessons(
    clock, direction, subject, lessons
):
    refused(note(direction, subject.teacher, "13:00", status="ABSENT"), "lesson_not_started")
    ahead = note(direction, subject.teacher, status="PRESENT", arrived_at="07:40")
    assert ahead.status_code == 400
    clock.move_to(at("12:00"))
    after = note(direction, subject.teacher, status="PRESENT", arrived_at="09:30")
    assert after.status_code == 400
    assert note(direction, subject.teacher, "10:00", status="ABSENT").status_code == 404


def test_an_arrival_already_noted_is_never_expected_twice(direction, teacher, rooms, lessons):
    scanned(teacher, rooms[0])
    rules(direction, check_in_mode="LESSON")
    assert [row["start_time"] for row in arrivals(direction)["results"]] == ["07:30", "13:00"]


def test_the_month_of_a_teacher(clock, direction, teacher, subject, rooms, lessons):
    scanned(teacher, rooms[0])
    clock.move_to(at("18:00"))
    url = f"{URL}teachers/{subject.teacher.pk}/"
    body = direction.get(url).json()
    assert body["month"] == "2026-09"
    assert [row["state"] for row in body["results"]] == ["MISSING", "ON_TIME"]
    assert direction.get(url, {"month": "2026-08"}).json()["results"] == []
    assert direction.get(url, {"month": "2026-13"}).status_code == 400


def test_only_the_direction_follows_and_corrects(teacher, subject, rooms, lessons):
    page = f"{URL}teachers/{subject.teacher.pk}/"
    for path in (f"{URL}arrivals/", page, f"{URL}room-codes/"):
        assert teacher.get(path).status_code == 403
    assert note(teacher, subject.teacher, status="ABSENT").status_code == 403
    assert teacher.post(f"{page}unlink-phone/").status_code == 403
    assert teacher.post(f"{URL}room-codes/{rooms[0].pk}/renew/").status_code == 403


def test_each_active_room_has_its_own_code(direction, classroom, rooms, lessons):
    rooms[1].is_active = False
    rooms[1].save()
    (row,) = direction.get(f"{URL}room-codes/").json()["results"]
    assert (row["name"], row["usual_classroom"]) == ("Salle 1", classroom.name)
    assert row["code"] == rooms[0].qr_token.hex != rooms[1].qr_token.hex


def test_an_hourly_teacher_needs_a_rate(direction, teacher, subject):
    url = f"/api/teachers/{subject.teacher.pk}/"
    assert direction.get(url).json()["contract_type"] == "PERMANENT"
    hourly = {"contract_type": "HOURLY"}
    assert direction.patch(url, hourly, format="json").status_code == 400
    response = direction.patch(url, {**hourly, "hourly_rate": 2500}, format="json")
    assert (response.json()["contract_type"], response.json()["hourly_rate"]) == ("HOURLY", 2500)
    assert direction.patch(url, {"hourly_rate": None}, format="json").status_code == 400
    assert not {"contract_type", "hourly_rate"} & teacher.get(url).json().keys()


def test_a_teacher_with_arrivals_is_not_deleted(school, direction, rooms, lessons):
    leaving = make_teacher(make_classroom(school, name="CP2"))
    leaving.classroom_teachers.all().delete()
    CheckIn.objects.create(
        school=school,
        teacher=leaving,
        date=MONDAY,
        start_time="07:30",
        end_time="08:30",
        label="Matin",
        status="ABSENT",
    )
    assert direction.delete(f"/api/teachers/{leaving.pk}/").status_code == 409
