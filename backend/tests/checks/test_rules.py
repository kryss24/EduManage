"""Les six contrôles : ce qu'ils signalent, et ce qui se règle tout seul."""

import datetime

import pytest
from django.core.management import CommandError, call_command

from apps.academics.models import Student
from apps.attendance.models import RollCall
from apps.checkins.models import CheckIn
from apps.checks.models import Finding
from apps.checks.runner import check_school, last_days
from apps.tenants.models import School
from tests.attendance.attendance_helpers import absent, correct, done, justify, present, rules
from tests.badges.badge_helpers import close, scan_of
from tests.checkins.checkin_helpers import MONDAY, at, note, scanned
from tests.rls_testkit import restricted_role

pytestmark = pytest.mark.django_db


def open_kinds():
    rows = Finding.objects.filter(closed_at__isnull=True)
    return sorted(rows.values_list("kind", flat=True))


def only(direction, *checks, **fields):
    """Un seul contrôle à la fois, pour lire un seul constat."""
    names = ["missing_check_in", "missing_roll_call", "wrong_room", "left_during_day"]
    names += ["phone_clock", "repeated_absences"]
    switches = {f"check_{name}": name in checks for name in names}
    rules(direction, **switches, **fields)


def test_a_lesson_without_check_in_until_somebody_notes_it(
    premium, direction, subject, clock, commit, students
):
    only(direction, "missing_check_in")
    done(direction, subject.classroom)
    check_school(premium)
    assert open_kinds() == []  # pas encore en retard
    clock.move_to(at("07:46"))
    assert check_school(premium) == 1
    assert check_school(premium) == 0
    row = Finding.objects.get()
    assert (row.teacher_id, f"{row.time:%H:%M}") == (subject.teacher_id, "07:30")
    assert row.classroom_id == subject.classroom_id
    with commit():
        assert (
            note(direction, subject.teacher, status="PRESENT", arrived_at="07:28").status_code
            == 200
        )
    row.refresh_from_db()
    assert row.closed_at
    assert row.closed_by is None


def test_a_missing_call_at_the_end_of_the_lesson(premium, direction, classroom, students, clock):
    only(direction, "missing_roll_call")
    clock.move_to(at("12:00", MONDAY + datetime.timedelta(days=7)))
    check_school(premium)
    assert open_kinds() == []  # l'école n'a encore jamais fait l'appel
    done(direction, classroom, day=MONDAY)
    check_school(premium)
    assert open_kinds() == []  # aucun appel de la journée : sans doute un jour férié
    clock.move_to(at("18:00", MONDAY + datetime.timedelta(days=7)))
    done(direction, classroom, day=MONDAY + datetime.timedelta(days=7), start="13:00")
    check_school(premium)
    assert open_kinds() == ["MISSING_ROLL_CALL"]
    done(direction, classroom, day=MONDAY + datetime.timedelta(days=7))
    check_school(premium)
    assert open_kinds() == []


def test_a_class_without_pupils_has_no_missing_call(premium, direction, classroom, clock, students):
    only(direction, "missing_roll_call")
    done(direction, classroom)
    Student.objects.update(is_active=False)
    clock.move_to(at("18:00"))
    check_school(premium)
    assert open_kinds() == []


def test_another_room(premium, direction, teacher, rooms):
    only(direction, "wrong_room")
    scanned(teacher, rooms[1])
    check_school(premium)
    assert Finding.objects.get().kind == "WRONG_ROOM"


def test_present_then_absent(premium, direction, classroom, students, clock, commit):
    only(direction, "left_during_day")
    clock.move_to(at("13:30"))
    done(direction, classroom, absent(students[1]))
    afternoon = done(direction, classroom, absent(students[0]), absent(students[1]), start="13:00")
    check_school(premium)
    row = Finding.objects.get()  # l'élève déjà absent le matin n'est pas signalé
    assert row.student_id == students[0].pk
    assert row.label.startswith("Présent")
    assert row.label.endswith("l'après-midi")
    with commit():
        correct(direction, afternoon, present(students[0]))
    assert open_kinds() == []
    with commit():
        correct(direction, afternoon, absent(students[0]))
    assert open_kinds() == ["LEFT_DURING_DAY"]  # vrai de nouveau
    with commit():
        justify(direction, students[0])
    assert open_kinds() == []


def test_doubtful_phone_times(premium, direction, classroom, students, teacher, rooms):
    only(direction, "phone_clock")
    scanned(teacher, rooms[0])
    done(direction, classroom)
    CheckIn.objects.update(doubt="CLOCK")
    RollCall.objects.update(doubt="LATE")
    check_school(premium)
    labels = set(Finding.objects.values_list("label", flat=True))
    assert labels == {"Heure du téléphone à vérifier", "Reçu plus de 48 h après"}


def test_repeated_absences_at_each_step(premium, direction, classroom, students, sequence, clock):
    """Deux heures par matin : signalé à 2 h, puis de nouveau à 4 h même si c'était traité."""
    only(direction, "repeated_absences", repeated_absence_hours=2)
    sequence.start_date, sequence.end_date = MONDAY, MONDAY + datetime.timedelta(days=30)
    sequence.save()
    user = School.objects.get(pk=premium.pk).users.first()
    done(direction, classroom, absent(students[0]))
    check_school(premium)
    first = Finding.objects.get()
    assert first.label == "2 h d'absence non justifiées"
    first.closed_at, first.closed_by = first.created_at, user
    first.save()
    check_school(premium)
    assert open_kinds() == []  # traité : ne revient pas
    week_after = MONDAY + datetime.timedelta(days=7)
    clock.move_to(at("09:00", week_after))
    done(direction, classroom, absent(students[0]), day=week_after)
    check_school(premium)
    assert Finding.objects.get(closed_at__isnull=True).label == "4 h d'absence non justifiées"


def test_nothing_below_premium(premium, direction, classroom, students, clock):
    done(direction, classroom)
    School.objects.filter(pk=premium.pk).update(plan="STANDARD")
    premium.refresh_from_db()
    clock.move_to(at("18:00"))
    assert check_school(premium) == 0
    assert not Finding.objects.exists()


def test_the_command_checks_every_premium_school(
    premium, direction, classroom, students, clock, capsys, settings
):
    clock.move_to(at("18:00", MONDAY + datetime.timedelta(days=1)))
    done(direction, classroom)
    done(direction, classroom, start="13:00")
    settings.RLS_ENFORCED = True
    with restricted_role():
        call_command("run_checks", "--days", "2")
    assert "1 école(s) contrôlée(s), 2 constat(s)" in capsys.readouterr().out
    assert Finding.objects.filter(day=MONDAY).count() == 2  # matin et après-midi
    with pytest.raises(CommandError):
        call_command("run_checks", "--days", "0")


def test_a_failing_school_does_not_stop_the_others(premium, monkeypatch):
    def broken(*args):
        raise RuntimeError

    monkeypatch.setattr("apps.checks.management.commands.run_checks.check_school", broken)
    with pytest.raises(CommandError, match="1 école"):
        call_command("run_checks")


def test_last_days(premium):
    assert last_days(premium, 2) == [MONDAY, MONDAY - datetime.timedelta(days=1)]


def test_the_card_time_is_told(premium, direction, classroom, students, cards, clock):
    only(direction, "left_during_day")
    clock.move_to(at("07:35"))
    close(direction, classroom, scans=[scan_of(cards[0], "07:34")])
    clock.move_to(at("13:05"))
    done(direction, classroom, absent(students[0]), start="13:00")
    check_school(premium)
    row = Finding.objects.get()
    lines = direction.get(f"/api/checks/{row.pk}/").json()["lines"]
    assert lines[0].startswith("Carte scannée à 07:34. Noté")
    assert " absent" in lines[0]
    assert " à 13:00 par " in lines[0]
