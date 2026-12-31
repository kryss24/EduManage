"""Alerte au parent à la fin de l'appel : une par enfant et par demi-journée."""

import datetime

import pytest
from rest_framework_simplejwt.tokens import AccessToken

from apps.communications.models import Notification
from apps.communications.notifications import notify_justification_decided
from apps.tenants.models import School
from tests.attendance.attendance_helpers import (
    MONDAY,
    absent,
    call,
    correct,
    done,
    justify,
    late,
    present,
    reason_data,
    rules,
)
from tests.attendance.conftest import lessons, nine_o_clock  # noqa: F401
from tests.factories import StudentGuardianFactory
from tests.finance.payment_helpers import make_parent
from tests.rls_testkit import restricted_role

from .helpers import NOTIFICATIONS

pytestmark = [pytest.mark.django_db, pytest.mark.usefixtures("lessons")]


@pytest.fixture
def commit(django_capture_on_commit_callbacks):
    return lambda: django_capture_on_commit_callbacks(execute=True)


@pytest.fixture(autouse=True)
def long_session(monkeypatch):
    monkeypatch.setattr(AccessToken, "lifetime", datetime.timedelta(days=3))


@pytest.fixture
def girl(child):
    child.first_name, child.gender = "Marie-Claire", "F"
    child.save()
    return child


def titles(client):
    return [row["title"] for row in client.get(NOTIFICATIONS).json()["results"]]


def test_the_parent_is_told_when_the_call_ends(commit, direction, classroom, girl, parent):
    with commit():
        done(direction, classroom, absent(girl))
    (row,) = parent.get(NOTIFICATIONS).json()["results"]
    assert (row["title"], row["category"]) == ("Marie-Claire est notée absente", "ATTENDANCE")
    assert row["message"] == "Ce matin, lundi 7 septembre. Appel terminé à 09:00."
    assert row["link"] == f"/parent/attendance?child={girl.pk}&reason=2026-09-07"


def test_a_late_boy(commit, direction, classroom, child, parent):
    child.first_name, child.gender = "Junior", "M"
    child.save()
    with commit():
        done(direction, classroom, late(child, 12))
    (row,) = parent.get(NOTIFICATIONS).json()["results"]
    assert row["title"] == "Junior est arrivé en retard"
    assert row["message"] == "Ce matin, lundi 7 septembre, 12 min de retard."
    assert "reason" not in row["link"]


def test_one_message_per_half_day_even_with_a_call_per_lesson(
    commit,
    direction,
    classroom,
    girl,
    parent,
    nine_o_clock,  # noqa: F811
):
    rules(direction, roll_call_mode="LESSON")
    nine_o_clock.shift(datetime.timedelta(hours=5))
    for start in ("07:30", "08:30", "13:00"):
        with commit():
            done(direction, classroom, absent(girl), start=start)
    events = Notification.objects.order_by("created_at").values_list("event", flat=True)
    assert [event.split(":")[2] for event in events] == ["AM", "PM"]
    assert "Cet après-midi" in Notification.objects.latest("created_at").message


def test_each_child_and_each_parent(commit, direction, classroom, students, parent, parent_user):
    StudentGuardianFactory(student=students[1], guardian=parent_user.guardian_profiles.get())
    make_parent(students[0])
    with commit():
        done(direction, classroom, absent(students[0]), late(students[1], 20))
    assert len(titles(parent)) == 2
    assert Notification.objects.count() == 3


def test_a_correction_reassures_once_then_warns_again(commit, direction, classroom, girl, parent):
    with commit():
        pk = done(direction, classroom, absent(girl))
    for marks in ([present(girl)], [absent(girl)]):
        with commit():
            assert correct(direction, pk, *marks).status_code == 200
    assert titles(parent) == [
        "Marie-Claire est notée absente",
        "Marie-Claire était bien présente",
        "Marie-Claire est notée absente",
    ]
    reassured = Notification.objects.get(title__contains="bien présente")
    assert reassured.message == "Ce matin, lundi 7 septembre. L'école a corrigé l'appel."


def test_a_correction_that_changes_nothing_for_the_parent(
    commit, direction, classroom, girl, parent
):
    """Absente aux deux cours : la rassurer pour le premier serait faux."""
    rules(direction, roll_call_mode="LESSON")
    with commit():
        first = done(direction, classroom, absent(girl))
    with commit():
        done(direction, classroom, absent(girl), start="08:30")
    with commit():
        correct(direction, first, present(girl))
    assert titles(parent) == ["Marie-Claire est notée absente"]


def test_a_forgotten_absence_is_announced_by_the_correction(
    commit, direction, classroom, girl, parent
):
    with commit():
        pk = done(direction, classroom)
    assert titles(parent) == []
    with commit():
        correct(direction, pk, absent(girl))
    assert titles(parent) == ["Marie-Claire est notée absente"]


def test_a_past_day_is_dated(commit, direction, classroom, girl, parent, nine_o_clock):  # noqa: F811
    nine_o_clock.shift(datetime.timedelta(days=1))
    with commit():
        done(direction, classroom, absent(girl), day=MONDAY)
    assert Notification.objects.get().message.startswith("Lundi 7 septembre, le matin. ")


def test_no_reason_is_asked_twice(commit, direction, classroom, girl, parent, nine_o_clock):  # noqa: F811
    nine_o_clock.shift(datetime.timedelta(hours=5))
    done(direction, classroom, absent(girl))
    assert justify(direction, girl).status_code == 201
    with commit():
        done(direction, classroom, absent(girl), start="13:00")
    assert "reason" not in Notification.objects.get().link


@pytest.mark.parametrize("off", ["setting", "plan"])
def test_no_alert_without_the_setting_or_the_plan(
    off, commit, direction, school, classroom, girl, parent
):
    if off == "setting":
        rules(direction, absence_alerts=False)
    else:
        School.objects.filter(pk=school.pk).update(plan="STARTER")
    with commit():
        assert call(direction, classroom, absent(girl)).status_code == 201
    assert not Notification.objects.exists()


def test_a_failing_alert_never_blocks_the_call(commit, direction, classroom, girl, monkeypatch):
    def broken(*args):
        raise RuntimeError

    monkeypatch.setattr("apps.communications.receivers.alert_parents", broken)
    with commit():
        done(direction, classroom, absent(girl))


def test_with_the_restricted_role(direction, classroom, girl, parent_user, settings):
    from apps.attendance.models import RollCall
    from apps.communications.receivers import on_roll_call_closed

    done(direction, classroom, absent(girl))
    roll_call = RollCall.objects.select_related("school").get()
    settings.RLS_ENFORCED = True
    with restricted_role():
        on_roll_call_closed(RollCall, roll_call)
    assert Notification.objects.get().user_id == parent_user.pk


@pytest.mark.parametrize(
    ("status", "title", "answer"),
    [
        ("ACCEPTED", "L'absence de {} est justifiée", "L'école a accepté votre motif."),
        ("REFUSED", "Motif d'absence de {} refusé", "L'école n'a pas accepté votre motif."),
    ],
)
def test_the_answer_to_a_reason(status, title, answer, direction, classroom, girl, parent):
    done(direction, classroom, absent(girl))
    url = f"/api/parent/children/{girl.pk}/absence-reasons/"
    assert parent.post(url, reason_data(), format="multipart").status_code == 201
    row = girl.justifications.select_related("school", "student").get()
    row.status, row.decided_at = status, row.created_at
    notify_justification_decided(row)
    sent = Notification.objects.get()
    assert (sent.title, sent.message) == (
        title.format("Marie-Claire"),
        f"Lundi 7 septembre. {answer}",
    )
