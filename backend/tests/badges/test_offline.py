"""Ce que l'enseignant emporte dans son téléphone, et son arrivée envoyée plus tard."""

import datetime

import pytest

from apps.academics.models import Teacher
from apps.checkins.models import CheckIn
from tests.academics.student_helpers import make_classroom
from tests.checkins.checkin_helpers import ANDROID, URL, arrivals, note
from tests.factories import UserFactory
from tests.grades.grade_helpers import make_teacher

from .badge_helpers import MONDAY, at, phone_time, refused

pytestmark = pytest.mark.django_db
OFFLINE = "/api/badges/offline/"


def send(client, room, when):
    data = {"code": room.qr_token.hex, "phone_time": when}
    return client.post(URL, data, format="json", HTTP_USER_AGENT=ANDROID)


def test_a_week_of_calls_with_one_list_per_class(teacher, cards):
    body = teacher.get(OFFLINE).json()
    assert body["until"] == "2026-09-13"
    assert [(s["date"], s["start_time"]) for s in body["slots"]] == [
        ("2026-09-07", "07:30"),
        ("2026-09-07", "13:00"),
    ]
    (listed,) = body["classrooms"]
    assert [row["card_code"] for row in listed["pupils"]] == cards
    assert body["check_in"]["active"] is True
    assert [s["start_time"] for s in body["check_in"]["shifts"]] == ["07:30", "13:00"]


def test_only_the_teacher_own_lessons(auth_client, direction, school, subject, cards):
    assert direction.get(OFFLINE).json()["classrooms"] == []
    colleague = make_teacher(make_classroom(school, name="CP2"))
    assert auth_client(colleague.user).get(OFFLINE).json()["slots"] == []
    head = UserFactory(school=school)
    Teacher.objects.filter(pk=subject.teacher_id).update(user=head)
    assert len(auth_client(head).get(OFFLINE).json()["slots"]) == 2


def test_an_arrival_sent_later_keeps_its_time(direction, teacher, rooms, lessons, clock):
    clock.move_to(at("15:00"))
    assert send(teacher, rooms[0], phone_time("07:26", "15:00")).status_code == 201
    row = CheckIn.objects.get()
    assert (f"{row.arrived_at:%H:%M}", row.late_minutes, row.offline) == ("07:26", 0, True)
    assert arrivals(direction)["results"][0]["doubt"] is None


def test_a_doubtful_arrival_is_flagged_until_the_direction_settles_it(
    direction, teacher, subject, rooms, lessons, clock
):
    clock.move_to(at("15:00", MONDAY + datetime.timedelta(days=3)))
    when = phone_time("07:26", "15:00", sent_day=MONDAY + datetime.timedelta(days=3))
    assert send(teacher, rooms[0], when).status_code == 201
    assert arrivals(direction, date=str(MONDAY))["results"][0]["doubt"] == "LATE"
    response = note(direction, subject.teacher, status="PRESENT", arrived_at="07:50")
    assert response.json()["results"][0]["doubt"] is None


def test_what_the_direction_noted_wins(direction, teacher, subject, rooms, lessons, clock):
    clock.move_to(at("15:00"))
    note(direction, subject.teacher, status="PRESENT", arrived_at="07:50")
    assert send(teacher, rooms[0], phone_time("07:26", "15:00")).status_code == 201
    assert f"{CheckIn.objects.get().arrived_at:%H:%M}" == "07:50"


def test_a_record_older_than_a_month_is_refused(teacher, rooms, lessons, clock):
    later = MONDAY + datetime.timedelta(days=31)
    clock.move_to(at("15:00", later))
    refused(
        send(teacher, rooms[0], phone_time("07:26", "15:00", sent_day=later)),
        "phone_record_too_old",
    )
