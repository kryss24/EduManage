"""Ce qui fait qu'un cours compte, et ce que la direction décide."""

import pytest
from django.core.management import call_command

from apps.payroll.models import TeachingHour
from apps.scheduling.models import TimetableEntry
from tests.attendance.attendance_helpers import call
from tests.factories import SuperAdminFactory, TeacherFactory

from .pay_helpers import (
    MONDAY,
    OCTOBER,
    SEPTEMBER,
    WEEK,
    at,
    decide,
    done,
    ids,
    note,
    read,
    refused,
    rules,
    states,
    teach,
)

pytestmark = pytest.mark.django_db
MORNING = [("07:30", "PENDING", ""), ("08:30", "PENDING", "")]


def test_a_lesson_counts_with_an_arrival_and_a_roll_call(
    direction, hourly, classroom, students, clock
):
    assert states(direction, hourly) == []  # aucun cours terminé
    clock.move_to(at("12:00"))
    assert states(direction, hourly) == []  # ni appel ni arrivée : peut-être un jour férié
    note(direction, hourly, status="PRESENT", arrived_at="07:28")
    assert {cause for _, _, cause in states(direction, hourly)} == {"NO_ROLL_CALL"}
    done(direction, classroom)
    assert states(direction, hourly) == MORNING
    clock.move_to(at("18:00"))
    assert states(direction, hourly)[2] == ("13:00", "NOT_COUNTED", "NO_CHECK_IN")
    note(direction, hourly, start="13:00", status="ABSENT")
    assert states(direction, hourly)[2] == ("13:00", "NOT_COUNTED", "ABSENT")


def test_a_late_arrival_loses_only_the_first_lesson(direction, hourly, classroom, students, clock):
    """Limite de 30 minutes : arrivé à 8 h 20, le cours de 8 h 30 compte."""
    rules(direction, uncounted_after_minutes=30)
    clock.move_to(at("12:00"))
    teach(direction, hourly, classroom, arrived="08:20")
    assert states(direction, hourly) == [("07:30", "NOT_COUNTED", "TOO_LATE"), MORNING[1]]
    rules(direction, uncounted_after_minutes=60)
    assert states(direction, hourly) == MORNING
    note(direction, hourly, status="PRESENT", arrived_at="08:40", reason="Vu au portail")
    assert states(direction, hourly)[0][2] == "TOO_LATE"  # arrivé après la fin du cours


def test_what_the_direction_reads(direction, cashier, hourly, classroom, students, clock):
    clock.move_to(at("12:00"))
    teach(direction, hourly, classroom, arrived="07:52")
    body = read(cashier, f"teachers/{hourly.pk}/hours/", month=SEPTEMBER)
    first = body["hours"][-1]
    shown = {key: first[key] for key in ("arrived_at", "late_minutes", "roll_call_at", "minutes")}
    assert shown == {
        "arrived_at": "07:52",
        "late_minutes": 22,
        "roll_call_at": "12:00",
        "minutes": 60,
    }
    summary = read(cashier, "hours/", month=SEPTEMBER)["teachers"]
    assert summary == [body["summary"]]
    assert (summary[0]["pending_minutes"], summary[0]["validated_amount"]) == (120, 0)


def test_decisions(direction, hourly, classroom, students, clock):
    clock.move_to(at("18:00"))
    teach(direction, hourly, classroom)
    states(direction, hourly)
    first, second, third = ids()
    assert decide(direction, [first, third]).status_code == 204  # même un cours non compté
    missing = decide(direction, [second], "REJECTED")
    assert missing.status_code == 400
    assert decide(direction, [second], "REJECTED", "Donné par un collègue").status_code == 204
    assert [status for _, status, _ in states(direction, hourly)] == [
        "VALIDATED",
        "REJECTED",
        "VALIDATED",
    ]
    summary = read(direction, "hours/", month=SEPTEMBER)["teachers"][0]
    assert (summary["validated_minutes"], summary["validated_amount"]) == (120, 3_000)
    assert decide(direction, [second, third], "PENDING").status_code == 204
    assert states(direction, hourly)[1:] == [MORNING[1], ("13:00", "NOT_COUNTED", "NO_CHECK_IN")]


def test_who_decides(direction, cashier, teacher, auth_client, premium, hourly, clock):
    assert decide(cashier, ids() or [str(hourly.pk)]).status_code == 403
    assert teacher.get("/api/payroll/hours/").status_code == 403
    admin = auth_client(SuperAdminFactory())
    headers = {"X-School-Id": str(premium.pk)}
    data = {"hours": [str(hourly.pk)], "status": "VALIDATED"}
    response = admin.post("/api/payroll/hours/decide/", data, format="json", headers=headers)
    refused(response, "direction_only", 403)
    assert decide(direction, [str(hourly.pk)]).status_code == 404


def test_the_timetable_changes_afterwards(direction, hourly, classroom, students, clock):
    clock.move_to(at("12:00"))
    teach(direction, hourly, classroom)
    call_command("record_hours")
    entry = TimetableEntry.objects.get(period__name="H1")
    change = {"entry": str(entry.pk), "date": str(MONDAY), "kind": "CANCELLED"}
    assert direction.post("/api/timetable/changes/", change, format="json").status_code == 201
    assert states(direction, hourly) == MORNING[1:]  # annulé : le cours n'a pas eu lieu
    clock.move_to(at("12:00", MONDAY + WEEK))
    teach(direction, hourly, classroom, day=MONDAY + WEEK)
    call_command("record_hours")
    TimetableEntry.objects.get(period__name="H2").delete()
    afternoon = ("13:00", "NOT_COUNTED", "NO_CHECK_IN")
    assert states(direction, hourly) == [MORNING[1], afternoon, *MORNING]  # relevé avant : gardé
    clock.move_to(at("12:00", MONDAY + 2 * WEEK))
    entry.save()  # modifié ce jour-là : rien à relever avant
    TeachingHour.objects.all().delete()
    teach(direction, hourly, classroom, day=MONDAY + 2 * WEEK)
    assert states(direction, hourly) == [afternoon, afternoon, MORNING[0]]


def test_a_substitute_gets_the_hour(direction, hourly, premium, classroom, students, clock):
    clock.move_to(at("12:00"))
    other = TeacherFactory(school=premium, contract_type="HOURLY", hourly_rate=2000)
    entry = TimetableEntry.objects.get(period__name="H1")
    change = {"entry": str(entry.pk), "date": str(MONDAY), "kind": "REPLACED"}
    teach(direction, hourly, classroom)
    assert states(direction, hourly) == MORNING
    response = direction.post(
        "/api/timetable/changes/", {**change, "substitute": str(other.pk)}, format="json"
    )
    assert response.status_code == 201, response.content
    assert states(direction, hourly) == MORNING[1:]
    assert states(direction, other) == [("07:30", "NOT_COUNTED", "NO_CHECK_IN")]


def test_own_hours(direction, teacher, hourly, classroom, students, clock):
    clock.move_to(at("12:00"))
    teach(direction, hourly, classroom)
    body = teacher.get("/api/teachers/me/hours/", {"month": SEPTEMBER}).json()
    assert body["summary"]["pending_minutes"] == 120
    assert "decided_by" not in body["hours"][0]
    hourly.contract_type = "PERMANENT"
    hourly.save()
    body = teacher.get("/api/teachers/me/hours/").json()
    assert (body["summary"], body["hours"]) == (None, [])


def test_offers_and_months_without_check_in(direction, hourly, premium):
    refused(direction.get("/api/payroll/hours/", {"month": "2026-08"}), "check_in_disabled")
    assert read(direction, "hours/", month=OCTOBER)["teachers"][0]["pending_minutes"] == 0
    premium.plan = "STANDARD"
    premium.save()
    refused(direction.get("/api/payroll/hours/"), "plan_feature_unavailable", 403)
    refused(direction.get("/api/payroll/permanents/"), "plan_feature_unavailable", 403)


def test_before_the_check_in_started(direction, hourly, premium, classroom, students, clock):
    """Pointage mis en route le 14 : les cours du 7 restent à valider à la main."""
    clock.move_to(at("12:00", MONDAY + WEEK))
    settings = premium.settings
    settings.check_in_since = MONDAY + WEEK
    settings.save()
    teach(direction, hourly, classroom, day=MONDAY + WEEK)
    causes = [cause for _, _, cause in states(direction, hourly)]
    assert causes == ["BEFORE_START"] * 3 + ["", ""]


def test_a_roll_call_needs_no_second_look(direction, hourly, classroom, students, clock):
    """L'enseignant oublie l'appel, la direction le fait : les cours deviennent à valider."""
    clock.move_to(at("12:00"))
    note(direction, hourly, status="PRESENT", arrived_at="07:28")
    assert states(direction, hourly)[0][1] == "NOT_COUNTED"
    assert call(direction, classroom).status_code == 201
    assert states(direction, hourly) == MORNING
