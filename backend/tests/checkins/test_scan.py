"""Pointer : le bon moment, la bonne salle, le bon téléphone."""

import uuid

import pytest

from apps.accounts.models import User
from apps.checkins.models import CheckIn, TeacherPhone
from apps.core.models import AuditLog
from apps.scheduling.models import Room
from apps.tenants.models import School
from tests.academics.student_helpers import make_classroom
from tests.attendance.attendance_helpers import call, done
from tests.factories import SchoolFactory, UserFactory
from tests.grades.grade_helpers import make_teacher
from tests.scheduling.schedule_helpers import add_period, place

from .checkin_helpers import ANDROID, URL, at, refused, rules, scan, scanned

pytestmark = pytest.mark.django_db


def test_scanning_notes_the_arrival_and_offers_the_roll_call(
    teacher, rooms, classroom, students, lessons
):
    body = scanned(teacher, rooms[0])
    assert (body["next"]["arrived_at"], body["next"]["state"]) == ("07:25", "ON_TIME")
    assert body["next"]["other_room"] is None
    assert body["lesson"]["room"] == "Salle 1"
    assert body["roll_call"]["classroom"]["id"] == str(classroom.pk)
    assert [row["label"] for row in body["week"]] == ["Matin"]
    done(teacher, classroom, start=body["roll_call"]["start_time"])  # avant l'heure du cours
    assert teacher.get(f"{URL}mine/").json()["roll_call"] is None
    assert AuditLog.objects.filter(action="check_in").count() == 1


def test_without_check_in_the_roll_call_waits_for_the_lesson(
    direction, teacher, classroom, students, lessons
):
    rules(direction, check_in_enabled=False)
    refused(call(teacher, classroom), "lesson_not_started")


@pytest.mark.parametrize(
    ("hour", "state", "minutes"), [("07:44", "ON_TIME", 0), ("07:45", "LATE", 15)]
)
def test_the_direction_decides_when_a_teacher_is_late(
    clock, teacher, rooms, lessons, hour, state, minutes
):
    clock.move_to(at(hour))
    shift = scanned(teacher, rooms[0])["next"]
    assert (shift["state"], shift["late_minutes"]) == (state, minutes)


def test_check_in_opens_a_few_minutes_before_and_closes_with_the_lessons(
    clock, direction, teacher, rooms, lessons
):
    clock.move_to(at("07:19"))
    response = scan(teacher, rooms[0])
    refused(response, "too_early")
    assert "07:20" in response.json()["detail"]
    rules(direction, check_in_opens_before=20)
    assert teacher.get(f"{URL}mine/").json()["open"] is True
    clock.move_to(at("14:00"))
    refused(scan(teacher, rooms[0]), "no_lesson_today")
    assert not TeacherPhone.objects.exists()


def test_another_room_is_noted_and_flagged_never_refused(direction, teacher, rooms, lessons):
    assert scanned(teacher, rooms[1])["next"]["other_room"] == "Salle 2"
    (row, _afternoon) = direction.get(f"{URL}arrivals/").json()["results"]
    assert (row["expected_room"], row["other_room"], row["state"]) == (
        "Salle 1",
        "Salle 2",
        "ON_TIME",
    )


def test_the_room_of_the_lesson_in_progress_is_the_right_one(
    clock, direction, teacher, subject, rooms, lessons
):
    period = add_period(direction, "H3", "09:30", "10:30")
    assert place(direction, subject, period, room=str(rooms[1].pk)).status_code == 201
    clock.move_to(at("09:40"))
    body = scanned(teacher, rooms[1])
    assert body["next"]["other_room"] is None
    assert body["next"]["late_minutes"] == 130


def test_a_second_scan_keeps_the_first_time(clock, teacher, rooms, lessons):
    scanned(teacher, rooms[0])
    clock.move_to(at("08:10"))
    assert scanned(teacher, rooms[1])["next"]["arrived_at"] == "07:25"
    assert CheckIn.objects.count() == 1


def test_one_arrival_per_lesson_when_the_school_wants_it(
    clock, direction, teacher, subject, rooms, lessons
):
    rules(direction, check_in_mode="LESSON")
    assert scanned(teacher, rooms[0])["next"]["label"] == subject.name
    clock.move_to(at("08:22"))  # le premier cours finit, le suivant est déjà ouvert
    assert scanned(teacher, rooms[0])["next"]["start_time"] == "08:30"
    assert CheckIn.objects.count() == 2


def test_an_old_or_foreign_code_is_refused(direction, teacher, rooms, lessons):
    old = Room(qr_token=rooms[0].qr_token)
    url = f"{URL}room-codes/{rooms[0].pk}/renew/"
    assert direction.post(url).json()["code"] != old.qr_token.hex
    foreign = Room.objects.create(school=SchoolFactory(), name="Salle 1")
    for room in (old, foreign, Room(qr_token=uuid.uuid4())):
        refused(scan(teacher, room), "room_qr_unknown")
    response = teacher.post(URL, {"code": "https://exemple.test"}, format="json")
    refused(response, "room_qr_unknown")
    rooms[0].refresh_from_db()
    scanned(teacher, rooms[0])


def test_only_the_linked_phone_checks_in(
    clock, direction, auth_client, teacher, subject, rooms, lessons
):
    response = scan(teacher, rooms[0])
    cookie = response.cookies["edumanage_phone"]
    assert cookie["httponly"] and cookie["path"] == URL
    link = TeacherPhone.objects.get()
    assert link.name == "Téléphone Android" and cookie.value not in link.fingerprint
    clock.move_to(at("12:55"))
    other_phone = auth_client(subject.teacher.user)
    refused(scan(other_phone, rooms[0]), "phone_not_linked")
    page = f"{URL}teachers/{subject.teacher.pk}/"
    assert direction.get(page).json()["phone"]["name"] == "Téléphone Android"
    assert direction.post(f"{page}unlink-phone/").json()["phone"] is None
    refused(direction.post(f"{page}unlink-phone/"), "no_phone_linked")
    scanned(other_phone, rooms[0])


def test_one_phone_does_not_check_in_two_teachers(
    clock, direction, auth_client, teacher, school, rooms, lessons
):
    colleague = make_teacher(make_classroom(school, name="CP2"))
    entry = direction.get("/api/timetable/week/", {"room": str(rooms[0].pk)})
    assert entry.status_code == 200, entry.content
    lesson = entry.json()["lessons"][0]
    data = {"entry": lesson["entry"], "date": lesson["date"], "kind": "REPLACED"}
    data["substitute"] = str(colleague.pk)
    assert direction.post("/api/timetable/changes/", data, format="json").status_code == 201
    clock.move_to(at("08:25"))
    scanned(teacher, rooms[0])  # il garde le deuxième cours
    client = auth_client(colleague.user)
    client.cookies = teacher.cookies
    refused(scan(client, rooms[0]), "phone_already_used")


def test_not_active_in_the_school_or_in_its_plan(direction, teacher, school, rooms, lessons):
    rules(direction, check_in_enabled=False)
    refused(scan(teacher, rooms[0]), "check_in_disabled")
    School.objects.filter(pk=school.pk).update(plan=School.Plan.STARTER)
    refused(scan(teacher, rooms[0]), "plan_feature_unavailable", 403)
    mine = teacher.get(f"{URL}mine/").json()
    assert (mine["active"], mine["next"], mine["week"]) == (False, None, [])
    response = direction.patch("/api/school-settings/", {"check_in_enabled": True}, format="json")
    refused(response, "plan_feature_unavailable", 403)


def test_who_may_scan(auth_client, direction, school, rooms, lessons):
    assert scan(direction, rooms[0]).status_code == 404  # sans fiche d'enseignant
    assert direction.get(f"{URL}mine/").status_code == 404
    for role in (User.Role.CASHIER, User.Role.PARENT):
        client = auth_client(UserFactory(school=school, role=role))
        assert client.post(URL, {"code": "x"}, HTTP_USER_AGENT=ANDROID).status_code == 403
