"""Tableaux d'honneur : quand la liste se crée, qui y est, retraits et réglages."""

import pytest

from apps.academics.models import AcademicYear
from apps.core.models import AuditLog
from apps.grades.models import HonorRoll
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import UserFactory

from .grade_helpers import make_sequence, make_subject, make_teacher
from .workflow_helpers import grade_class, publish_all

URL = "/api/honor-rolls/"
SETTINGS = f"{URL}settings/"


@pytest.fixture
def second(classroom):
    return make_sequence(classroom.academic_year, 2)


@pytest.fixture
def trimester(direction, classroom, subject, sequence, second, students):
    """Moyennes du trimestre : Abena 14, Biyong 17, Fotso 13,5."""
    grade_class(subject, sequence, students, "12", "16", "13")
    publish_all(direction, classroom, sequence)
    grade_class(subject, second, students, "16", "18", "14")
    publish_all(direction, classroom, second)
    return students


def show(client, classroom, **params):
    response = client.get(URL, {"classroom": str(classroom.id), **params})
    assert response.status_code == 200, response.content
    return response.json()


def act(client, action, classroom, period="T1", student=None, **fields):
    data = {"classroom": str(classroom.id), "period": period, **fields}
    if student:
        data["student"] = str(student.id)
    return client.post(f"{URL}{action}/", data, format="json")


def configure(client, **data):
    return client.patch(SETTINGS, data, format="json")


def names(rows):
    return [row["last_name"] for row in rows]


def test_the_list_is_ready_once_the_whole_period_is_published(
    direction, classroom, subject, sequence, second, students
):
    grade_class(subject, sequence, students, "12", "16", "13")
    publish_all(direction, classroom, sequence)
    waiting = show(direction, classroom, period="T1")
    assert (waiting["status"], waiting["missing_sequences"]) == ("WAITING", [2])
    assert waiting["entries"] == [] and act(direction, "apply", classroom).status_code == 409

    grade_class(subject, second, students, "16", "18", "14")
    publish_all(direction, classroom, second)
    ready = show(direction, classroom)
    assert (ready["status"], ready["period"], ready["min_average"]) == ("READY", "T1", 14)
    assert [(r["last_name"], r["average"], r["rank"]) for r in ready["entries"]] == [
        ("Biyong", 17, 1),
        ("Abena", 14, 2),
    ]
    assert ready["class_size"] == 3


def test_a_later_setting_only_changes_a_list_on_request(direction, classroom, trimester):
    assert configure(direction, min_average=13).status_code == 200
    unchanged = show(direction, classroom)
    assert (unchanged["min_average"], unchanged["current_min_average"]) == (14, 13)
    assert names(unchanged["entries"]) == ["Biyong", "Abena"]
    applied = act(direction, "apply", classroom).json()
    assert names(applied["entries"]) == ["Biyong", "Abena", "Fotso"]


def test_the_minimum_of_a_class_comes_before_the_one_of_the_school(
    direction, classroom, subject, sequence, students
):
    other = make_classroom(classroom.school, "CP2")
    sent = {
        "frequency": "SEQUENCE",
        "min_average": 16,
        "classrooms": [{"id": str(classroom.id), "min_average": 13}],
    }
    shown = configure(direction, **sent).json()
    rows = {row["name"]: row["min_average"] for row in shown["classrooms"]}
    assert rows == {classroom.name: 13, other.name: None}
    grade_class(subject, sequence, students, "12", "15", "13")
    publish_all(direction, classroom, sequence)
    detail = show(direction, classroom)
    assert (detail["period"], names(detail["entries"])) == ("S1", ["Biyong", "Fotso"])
    back = configure(direction, classrooms=[{"id": str(classroom.id), "min_average": None}])
    assert show(direction, classroom)["current_min_average"] == back.json()["min_average"] == 16


def test_once_a_year(direction, classroom, subject, students):
    configure(direction, frequency="YEAR")
    for number in range(1, 7):
        assert not HonorRoll.objects.exists()
        sequence = make_sequence(classroom.academic_year, number)
        grade_class(subject, sequence, students, "14", str(10 + number), "10")
        publish_all(direction, classroom, sequence)
    detail = show(direction, classroom)
    assert [(r["last_name"], r["average"]) for r in detail["entries"]] == [("Abena", 14)]


def test_a_period_already_published_can_be_created_by_hand(direction, classroom, trimester):
    configure(direction, frequency="SEQUENCE")
    detail = show(direction, classroom, period="S2")
    assert (detail["status"], detail["entries"]) == ("NOT_CREATED", [])
    # La liste du trimestre, déjà créée, reste consultable.
    assert [p["key"] for p in detail["periods"]] == ["S1", "S2", "S3", "S4", "S5", "S6", "T1"]
    created = act(direction, "apply", classroom, "S2").json()
    assert names(created["entries"]) == ["Biyong", "Abena", "Fotso"]


def test_removing_then_restoring_a_pupil(direction, classroom, trimester):
    abena, _, fotso = trimester
    assert act(direction, "remove", classroom, student=abena).status_code == 400  # sans motif
    detail = act(direction, "remove", classroom, student=abena, reason="Conduite").json()
    assert names(detail["entries"]) == ["Biyong"]
    assert [(r["last_name"], r["reason"]) for r in detail["removed"]] == [("Abena", "Conduite")]
    assert detail["removed"][0]["removed_by_name"]
    codes = {
        act(direction, "remove", classroom, student=abena, reason="x").json()["code"],
        act(direction, "remove", classroom, student=fotso, reason="x").json()["code"],
        act(direction, "restore", classroom, student=fotso).json()["code"],
    }
    assert codes == {"already_removed", "not_on_honor_roll", "not_removed"}
    # Un nouveau calcul garde le retrait.
    assert names(act(direction, "apply", classroom).json()["entries"]) == ["Biyong"]
    restored = act(direction, "restore", classroom, student=abena).json()
    assert names(restored["entries"]) == ["Biyong", "Abena"] and restored["removed"] == []
    log = AuditLog.objects.get(action="remove_from_honor_roll")
    assert log.metadata["reason"] == "Conduite"


def test_a_pupil_who_arrived_during_the_term_has_no_average(
    direction, classroom, subject, sequence, second, students
):
    grade_class(subject, sequence, students, "15", "15", "15")
    publish_all(direction, classroom, sequence)
    late = make_student(classroom, last_name="Zogo")
    grade_class(subject, second, [*students, late], "15", "15", "15", "20")
    publish_all(direction, classroom, second)
    detail = show(direction, classroom)
    assert names(detail["entries"]) == ["Abena", "Biyong", "Fotso"]


def test_an_archived_year_cannot_change(direction, classroom, trimester):
    AcademicYear.objects.filter(pk=classroom.academic_year_id).update(
        is_active=False, is_archived=True
    )
    refused = act(direction, "remove", classroom, student=trimester[0], reason="Conduite")
    assert refused.status_code == 409
    assert len(show(direction, classroom)["entries"]) == 2


def test_refused_settings(direction, classroom, other_school):
    elsewhere = make_classroom(other_school)
    for sent in (
        {"min_average": 21},
        {"min_average": None},
        {"frequency": "MONTH"},
        {"classrooms": [{"id": str(elsewhere.id), "min_average": 12}]},
        {"classrooms": [{"id": str(classroom.id), "min_average": 12}] * 2},
    ):
        assert configure(direction, **sent).status_code == 400, sent


def test_only_the_direction(auth_client, direction, school, other_school, classroom, trimester):
    # Une matière sans note n'enlève rien aux bulletins déjà publiés.
    teacher = auth_client(
        make_subject(classroom, make_teacher(classroom, "EN"), "Anglais").teacher.user
    )
    clients = [teacher]
    clients += [auth_client(UserFactory(school=school, role=r)) for r in ("CASHIER", "PARENT")]
    for client in clients:
        assert client.get(URL, {"classroom": str(classroom.id)}).status_code == 403
        assert client.get(SETTINGS).status_code == 403
        assert act(client, "apply", classroom).status_code == 403
        sent = act(client, "remove", classroom, student=trimester[0], reason="x")
        assert sent.status_code == 403
    stranger = auth_client(UserFactory(school=other_school))
    assert stranger.get(URL, {"classroom": str(classroom.id)}).status_code == 404
    assert act(stranger, "remove", classroom, student=trimester[0], reason="x").status_code == 404
