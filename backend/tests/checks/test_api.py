"""La liste « À vérifier » de la direction."""

import datetime

import pytest

from apps.checks.models import Finding
from apps.checks.runner import check_school
from apps.communications.models import Notification
from apps.core.models import AuditLog
from apps.tenants.models import School
from tests.attendance.attendance_helpers import absent, done, refused
from tests.checkins.checkin_helpers import at, scanned
from tests.factories import SchoolFactory, UserFactory
from tests.finance.payment_helpers import make_parent

pytestmark = pytest.mark.django_db
URL = "/api/checks/"


@pytest.fixture
def findings(premium, direction, classroom, students, teacher, rooms, clock, commit):
    """Autre salle le matin, puis un élève parti et aucun pointage l'après-midi."""
    make_parent(students[0])
    scanned(teacher, rooms[1])
    done(direction, classroom)
    clock.move_to(at("13:20"))
    with commit():
        done(direction, classroom, absent(students[0]), start="13:00")
    check_school(premium)
    return {row.kind: row for row in Finding.objects.all()}


def listed(client, **params):
    response = client.get(URL, params)
    assert response.status_code == 200, response.content
    return response.json()


def test_the_list_and_its_filters(direction, findings, students, subject, classroom):
    body = listed(direction)
    assert (body["count"], body["open_count"]) == (3, 3)
    assert [row["time"] for row in body["results"]][-1] == "07:25"
    left = next(row for row in body["results"] if row["kind"] == "LEFT_DURING_DAY")
    assert left["who"] == f"{students[0].last_name} {students[0].first_name}"
    assert left["classroom_name"] == classroom.name
    kinds = {
        subject: {row["kind"] for row in listed(direction, subject=subject)["results"]}
        for subject in ("ROLL_CALL", "CHECK_IN", "ABSENCE")
    }
    assert kinds == {
        "ROLL_CALL": set(),
        "CHECK_IN": {"WRONG_ROOM", "MISSING_CHECK_IN"},
        "ABSENCE": {"LEFT_DURING_DAY"},
    }
    assert direction.get(URL, {"subject": "X"}).status_code == 400


def test_the_details(direction, findings):
    def lines(kind):
        return direction.get(f"{URL}{findings[kind].pk}/").json()["lines"]

    assert lines("WRONG_ROOM") == ["Salle 2 scannée à 07:25.", "Salle prévue : Salle 1."]
    assert lines("MISSING_CHECK_IN") == ["Arrivée attendue à 13:00. Rien n'est noté."]
    noted, told = lines("LEFT_DURING_DAY")
    assert " à 07:30 par " in noted
    assert told == "Parents prévenus à 13:20."
    assert Notification.objects.count() == 1


def test_close_with_a_comment_then_reopen(direction, findings, premium):
    url = f"{URL}{findings['LEFT_DURING_DAY'].pk}/"
    body = direction.post(f"{url}close/", {"comment": "Rentré malade"}, format="json").json()
    assert (body["comment"], bool(body["closed_at"]), bool(body["closed_by"])) == (
        "Rentré malade",
        True,
        True,
    )
    refused(direction.post(f"{url}close/", {}, format="json"), "already_closed")
    check_school(premium)
    assert listed(direction)["open_count"] == 2
    assert [row["kind"] for row in listed(direction, closed="true")["results"]] == [
        "LEFT_DURING_DAY"
    ]
    entry = AuditLog.objects.get(action="close_finding")
    assert "malade" not in str(entry.metadata)
    assert direction.post(f"{url}reopen/").json()["comment"] == ""
    refused(direction.post(f"{url}reopen/"), "not_closed")
    assert listed(direction)["open_count"] == 3


def test_reserved_to_the_direction(teacher, auth_client, school, findings):
    row = findings["LEFT_DURING_DAY"]
    cashier = auth_client(UserFactory(school=school, role="CASHIER"))
    for client in (teacher, cashier):
        assert client.get(URL).status_code == 403
        assert client.get(f"{URL}{row.pk}/").status_code == 403
        assert client.post(f"{URL}{row.pk}/close/").status_code == 403


def test_another_school_sees_nothing(auth_client, findings):
    stranger = auth_client(UserFactory(school=SchoolFactory(plan="PREMIUM")))
    assert listed(stranger)["count"] == 0
    row = findings["LEFT_DURING_DAY"]
    assert stranger.get(f"{URL}{row.pk}/").status_code == 404
    assert stranger.post(f"{URL}{row.pk}/close/").status_code == 404


def test_refused_below_premium(direction, findings, school):
    School.objects.filter(pk=school.pk).update(plan="STANDARD")
    refused(direction.get(URL), "plan_feature_unavailable", 403)


def test_few_queries(direction, findings, django_assert_max_num_queries):
    row = findings["LEFT_DURING_DAY"]
    Finding.objects.bulk_create(
        Finding(
            school=row.school,
            kind=row.kind,
            key=f"copy:{number}",
            label=row.label,
            day=row.day - datetime.timedelta(days=number),
            student=row.student,
            classroom=row.classroom,
        )
        for number in range(15)
    )
    with django_assert_max_num_queries(12):
        assert listed(direction)["count"] == 18
