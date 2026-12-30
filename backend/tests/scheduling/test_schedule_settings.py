"""Horaires et salles : tout s'enregistre ensemble, ou rien."""

import pytest

from apps.core.models import AuditLog
from tests.factories import SchoolFactory, UserFactory

from .schedule_helpers import URL, add_period, configure, place, refused, slot

pytestmark = pytest.mark.django_db


def test_settings(direction, first):
    early = slot("Trop tôt", "08:00", "09:00")
    refused(configure(direction, periods=[early]), "period_overlap")
    assert configure(direction, periods=[slot("Inverse", "10:00", "09:00")]).status_code == 400
    assert add_period(direction, "Récréation", "08:30", "09:00", True)
    assert configure(direction, rooms=[{"name": "Salle 1", "capacity": 40}]).status_code == 200
    assert configure(direction, rooms=[{"name": "salle 1"}]).json()["code"] == "room_name_taken"
    body = direction.get(f"{URL}settings/").json()
    assert body["school_days"] == [1, 2, 3, 4, 5]
    assert [row["start_time"] for row in body["periods"]] == ["07:30", "08:30"]
    assert [(row["name"], row["usual_classroom"]) for row in body["rooms"]] == [("Salle 1", None)]
    assert configure(direction, school_days=[6, 1, 2]).json()["school_days"] == [1, 2, 6]
    assert configure(direction, school_days=[8]).status_code == 400
    assert configure(direction, school_days=[]).status_code == 400


def test_settings_are_saved_together_or_not_at_all(direction, first, second, room):
    later = [
        slot("1re heure", "08:30", "09:30", id=first),
        slot("2e heure", "09:30", "10:30", id=second),
    ]
    other = configure(direction, rooms=[{"name": "Salle 7"}]).json()["rooms"][1]["id"]
    swapped = [{"id": room, "name": "Salle 7"}, {"id": other, "name": "Salle 6"}]
    before = direction.get(f"{URL}settings/").json()
    logs = AuditLog.objects.count()
    bad = [*swapped, {"name": "Salle 7"}]
    failed = configure(direction, school_days=[1], periods=later, rooms=bad)
    assert failed.status_code == 400
    assert direction.get(f"{URL}settings/").json() == before
    assert AuditLog.objects.count() == logs

    # Toute la journée est décalée, et deux salles échangent leur nom
    body = configure(direction, school_days=[1], periods=later, rooms=swapped).json()
    assert [row["start_time"] for row in body["periods"]] == ["08:30", "09:30"]
    assert [row["id"] for row in body["rooms"]] == [other, room]
    assert body["school_days"] == [1]
    body = configure(
        direction, deleted_periods=[first], periods=[slot("Accueil", "08:30", "09:30")]
    ).json()
    assert [row["name"] for row in body["periods"]] == ["Accueil", "2e heure"]


def test_settings_of_another_school_stay_out_of_reach(auth_client, direction, first, room):
    stranger = auth_client(UserFactory(school=SchoolFactory()))
    for changes in (
        {"deleted_periods": [first]},
        {"periods": [slot("Pris", "07:30", "08:30", id=first)]},
        {"rooms": [{"id": room, "name": "Prise"}]},
    ):
        assert configure(stranger, **changes).status_code == 400
    body = direction.get(f"{URL}settings/").json()
    assert (body["periods"][0]["name"], body["rooms"][0]["name"]) == ("1re heure", "Salle 6")


def test_what_is_used_is_protected(direction, subject, first, second, room):
    assert place(direction, subject, first, room=room).status_code == 201
    listed = direction.get(f"{URL}settings/").json()["rooms"][0]
    assert listed["usual_classroom"] == subject.classroom.name
    refused(configure(direction, deleted_periods=[first]), "period_has_lessons")
    as_break = slot("1re heure", "07:30", "08:30", True, id=first)
    refused(configure(direction, periods=[as_break]), "period_has_lessons")
    off = {"id": room, "name": "Salle 6", "is_active": False}
    refused(configure(direction, rooms=[off]), "room_has_lessons")
    refused(configure(direction, school_days=[2, 3]), "day_has_lessons")
    refused(direction.delete(f"/api/subjects/{subject.id}/"), "subject_has_lessons")
    left = configure(direction, deleted_periods=[second]).json()["periods"]
    assert [row["id"] for row in left] == [first]
