"""Faire l'appel : qui, quand, et ce qui est enregistré."""

import datetime

import pytest

from apps.accounts.models import User
from apps.attendance.models import Absence, RollCall
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import UserFactory
from tests.grades.grade_helpers import make_teacher

from .attendance_helpers import (
    MONDAY,
    URL,
    absent,
    call,
    correct,
    done,
    late,
    present,
    refused,
    rules,
)

pytestmark = pytest.mark.django_db


def day(client, **params):
    return client.get(f"{URL}roll-calls/", params).json()["results"]


def test_one_call_in_the_morning_and_one_in_the_afternoon_by_default(teacher, lessons):
    slots = day(teacher)
    assert [(s["label"], s["start_time"], s["end_time"]) for s in slots] == [
        ("Matin", "07:30", "09:30"),
        ("Après-midi", "13:00", "14:00"),
    ]
    assert [s["started"] for s in slots] == [True, False]


def test_the_school_may_ask_for_one_call_per_lesson(direction, teacher, subject, lessons):
    rules(direction, roll_call_mode="LESSON")
    slots = day(teacher)
    assert [s["start_time"] for s in slots] == ["07:30", "08:30", "13:00"]
    assert {s["label"] for s in slots} == {subject.name}


def test_the_afternoon_starts_when_the_school_says(direction, teacher, lessons):
    rules(direction, afternoon_starts_at="08:30")
    assert [s["end_time"] for s in day(teacher)] == ["08:30", "14:00"]


def test_only_missing_pupils_are_recorded(teacher, classroom, students, lessons):
    abena, biyong, _fotso = students
    response = call(teacher, classroom, absent(abena), late(biyong, 20))
    assert response.status_code == 201
    pupils = [(p["last_name"], p["status"], p["late_minutes"]) for p in response.json()["pupils"]]
    assert pupils == [("Abena", "ABSENT", 0), ("Biyong", "LATE", 20), ("Fotso", "PRESENT", 0)]
    assert Absence.objects.count() == 2
    roll_call = RollCall.objects.get()
    assert (roll_call.minutes, roll_call.pupil_count) == (120, 3)  # les deux cours du matin


def test_the_direction_decides_when_a_pupil_is_late(
    direction, teacher, classroom, students, lessons
):
    done(teacher, classroom, late(students[0], 9), late(students[1], 10))
    assert Absence.objects.get().student == students[1]
    rules(direction, late_after_minutes=5)
    sheet = teacher.get(
        f"{URL}roll-calls/sheet/",
        {"classroom": str(classroom.pk), "date": str(MONDAY), "start_time": "07:30"},
    )
    assert sheet.json()["late_after_minutes"] == 5


def test_a_call_is_done_once_then_corrected_by_the_direction_only(
    direction, teacher, classroom, students, lessons
):
    pk = done(teacher, classroom, absent(students[0]))
    refused(call(teacher, classroom), "roll_call_already_done")
    assert correct(teacher, pk, present(students[0])).status_code == 403
    response = correct(direction, pk, late(students[0], 25), reason="Arrivé à 7 h 55")
    assert response.status_code == 200
    (row,) = response.json()["corrections"]
    assert (row["old_status"], row["new_status"], row["new_minutes"]) == ("ABSENT", "LATE", 25)
    assert row["reason"] == "Arrivé à 7 h 55"
    assert correct(direction, pk, present(students[0])).status_code == 200
    assert not Absence.objects.exists()
    refused(correct(direction, pk, present(students[0])), "nothing_to_correct")
    assert correct(direction, pk, absent(students[0]), reason=" ").status_code == 400


def test_the_teacher_does_not_read_the_corrections(
    direction, teacher, classroom, students, lessons
):
    pk = done(teacher, classroom, absent(students[0]))
    correct(direction, pk, present(students[0]), reason="Hospitalisée")
    params = {"classroom": str(classroom.pk), "date": str(MONDAY), "start_time": "07:30"}
    assert teacher.get(f"{URL}roll-calls/sheet/", params).json()["corrections"] == []


def test_not_before_the_lesson_nor_the_next_day_for_a_teacher(
    nine_o_clock, auth_client, direction, teacher, subject, school, classroom, students, lessons
):
    refused(call(teacher, classroom, start="13:00"), "lesson_not_started")
    refused(call(direction, classroom, start="13:00"), "lesson_not_started")
    nine_o_clock.shift(datetime.timedelta(days=1))
    refused(call(auth_client(subject.teacher.user), classroom), "roll_call_day_over")
    done(auth_client(UserFactory(school=school)), classroom)


def test_another_teacher_sees_nothing(auth_client, classroom, school, lessons):
    stranger = auth_client(make_teacher(make_classroom(school, name="CP2")).user)
    assert day(stranger) == []
    assert call(stranger, classroom).status_code == 404


def test_a_substitute_does_the_call(direction, auth_client, classroom, students, school, lessons):
    substitute = make_teacher(make_classroom(school, name="CP2"))
    entry = direction.get("/api/timetable/entries/", {"classroom": str(classroom.pk)}).json()
    data = {"entry": entry["results"][0]["id"], "date": str(MONDAY), "kind": "REPLACED"}
    data["substitute"] = str(substitute.pk)
    assert direction.post("/api/timetable/changes/", data, format="json").status_code == 201
    done(auth_client(substitute.user), classroom)


def test_a_cancelled_lesson_is_not_called(direction, teacher, classroom, lessons):
    rows = direction.get("/api/timetable/entries/", {"classroom": str(classroom.pk)}).json()
    last = rows["results"][-1]  # rangés par heure
    data = {"entry": last["id"], "date": str(MONDAY), "kind": "CANCELLED"}
    assert direction.post("/api/timetable/changes/", data, format="json").status_code == 201
    assert [slot["label"] for slot in day(teacher)] == ["Matin"]


def test_changing_the_setting_never_counts_a_lesson_twice(
    direction, teacher, classroom, students, lessons
):
    done(teacher, classroom, absent(students[0]))
    rules(direction, roll_call_mode="LESSON")
    slots = day(teacher)
    assert [(s["start_time"], s["id"] is not None) for s in slots] == [
        ("07:30", True),
        ("13:00", False),
    ]
    assert call(teacher, classroom, start="08:30").status_code == 404


def test_a_pupil_of_another_class_is_refused(teacher, classroom, students, school, lessons):
    outsider = make_student(make_classroom(school, name="CP2"))
    assert call(teacher, classroom, absent(outsider)).status_code == 400


def test_the_same_pupil_twice_is_refused(teacher, classroom, students, lessons):
    response = call(teacher, classroom, absent(students[0]), late(students[0], 20))
    assert response.status_code == 400


def test_neither_the_cashier_nor_a_parent_enters(auth_client, school, parent, lessons):
    cashier = auth_client(UserFactory(school=school, role=User.Role.CASHIER))
    for client in (cashier, parent):
        assert client.get(f"{URL}roll-calls/").status_code == 403
