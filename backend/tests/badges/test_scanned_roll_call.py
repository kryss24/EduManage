"""Appel par scan, sans réseau ou non, sans doublon."""

import datetime
import uuid

import pytest

from apps.attendance.models import Absence, RollCall
from apps.badges.models import CardReading
from tests.academics.student_helpers import make_classroom, make_student
from tests.attendance.attendance_helpers import call
from tests.grades.grade_helpers import make_teacher

from .badge_helpers import (
    MONDAY,
    absent,
    at,
    card,
    close,
    late,
    phone_time,
    pupils,
    refused,
    scan_of,
    sheet,
)

pytestmark = pytest.mark.django_db


def test_scanned_late_and_without_card(direction, teacher, classroom, students, cards, clock):
    clock.move_to(at("07:50"))
    abena, biyong, fotso = students
    scans = [scan_of(cards[0]), scan_of(cards[1], "07:45")]
    response = close(
        teacher, classroom, late(biyong, 15), scans=scans, without_card=[str(fotso.pk)]
    )
    rows = pupils(response)
    assert rows["Abena"]["read_at"].startswith("2026-09-07T07:32")
    assert (rows["Biyong"]["status"], rows["Biyong"]["without_card"]) == ("LATE", False)
    assert (rows["Fotso"]["status"], rows["Fotso"]["without_card"]) == ("PRESENT", True)
    assert response.json()["slot"]["without_card"] == 1
    assert card(direction, abena)["current"]["last_read_at"] is not None


def test_a_strange_or_absent_card_never_blocks(teacher, classroom, students, school, cards):
    other = make_classroom(school, name="CP2")
    outsider = str(make_student(other).pk)
    scans = [scan_of("n'importe quoi"), scan_of(uuid.uuid4().hex), scan_of(cards[0])]
    response = close(teacher, classroom, absent(students[0]), scans=scans, without_card=[outsider])
    assert pupils(response)["Abena"]["status"] == "ABSENT"
    assert not CardReading.objects.exists()


def test_a_call_by_hand_stays_as_before(teacher, classroom, students, cards):
    rows = pupils(call(teacher, classroom, absent(students[0])))
    assert [row["without_card"] for row in rows.values()] == [False] * 3


def test_the_same_send_twice_counts_once(teacher, classroom, students, cards):
    key = uuid.uuid4()
    first = close(teacher, classroom, absent(students[0]), key=key)
    second = close(teacher, classroom, absent(students[0]), key=key)
    assert (first.status_code, second.status_code) == (201, 200)
    assert first.json() == second.json()
    assert (RollCall.objects.count(), Absence.objects.count()) == (1, 1)
    refused(close(teacher, classroom), "roll_call_already_done")


def test_a_later_try_after_a_cut_is_the_same_send(teacher, classroom, students, cards):
    key, mark = uuid.uuid4(), absent(students[0])
    assert close(teacher, classroom, mark, key=key).status_code == 201
    for sent in ("07:25", "07:26"):
        when = phone_time("07:25", sent)
        assert close(teacher, classroom, mark, key=key, phone_time=when).status_code == 200
    assert RollCall.objects.count() == 1


def test_an_offline_call_keeps_the_time_of_the_phone(teacher, classroom, students, cards, clock):
    clock.move_to(at("16:00", MONDAY + datetime.timedelta(days=1)))
    when = phone_time("07:40", "16:01", sent_day=MONDAY + datetime.timedelta(days=1))
    slot = close(teacher, classroom, phone_time=when).json()["slot"]
    assert slot["done_at"].startswith("2026-09-07T07:40")
    assert slot["doubt"] is None


@pytest.mark.parametrize(
    ("days", "sent", "doubt"), [(3, "16:00", "LATE"), (1, "15:30", "CLOCK"), (0, "07:40", "CLOCK")]
)
def test_a_doubtful_time_is_flagged(teacher, classroom, cards, clock, days, sent, doubt):
    day = MONDAY + datetime.timedelta(days=days)
    clock.move_to(at("16:00", day))
    when = phone_time("07:40", sent, sent_day=day)
    assert close(teacher, classroom, phone_time=when).json()["slot"]["doubt"] == doubt


def test_an_old_or_foreign_offline_call_is_refused(auth_client, school, classroom, cards, clock):
    stranger = auth_client(make_teacher(make_classroom(school, name="CP2")).user)
    when = phone_time("07:40", "07:25")
    assert close(stranger, classroom, phone_time=when).status_code == 404


def test_the_teacher_cannot_use_the_phone_time_of_another_day(teacher, classroom, cards, clock):
    tuesday = MONDAY + datetime.timedelta(days=1)
    clock.move_to(at("08:00", tuesday))
    when = phone_time("07:55", "08:00", day=tuesday)
    refused(close(teacher, classroom, phone_time=when), "roll_call_day_over")


def test_a_pupil_gone_since_is_left_out_of_an_offline_call(teacher, classroom, students, cards):
    students[0].is_active = False
    students[0].save()
    when = phone_time("07:25", "07:25")
    rows = pupils(close(teacher, classroom, absent(students[0]), phone_time=when))
    assert "Abena" not in rows
    assert not Absence.objects.exists()


def test_the_sheet_gives_the_codes_until_the_call_is_done(teacher, classroom, cards):
    listed = sheet(teacher, classroom).json()
    assert [row["card_code"] for row in listed["pupils"]] == cards
    assert listed["server_time"]
    close(teacher, classroom)
    listed = sheet(teacher, classroom).json()
    assert {row["card_code"] for row in listed["pupils"]} == {None}
