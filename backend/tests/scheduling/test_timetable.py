"""Emploi du temps : réglages, refus des doublons, changements ponctuels et vues."""

import datetime

import pytest

from apps.core.models import AuditLog
from apps.scheduling.models import Period, TimetableChange, TimetableEntry
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import ClassroomTeacherFactory, SchoolFactory, UserFactory
from tests.finance.payment_helpers import make_parent
from tests.grades.conftest import auth_client, classroom, direction, subject  # noqa: F401
from tests.grades.grade_helpers import make_subject, make_teacher

pytestmark = pytest.mark.django_db
URL = "/api/timetable/"
MONDAY = datetime.date(2027, 1, 11)  # année 2026-2027 des tests
TUESDAY = MONDAY + datetime.timedelta(days=1)


def period(client, name, start, end, **fields):
    data = {"name": name, "start_time": start, "end_time": end, **fields}
    return client.post(f"{URL}periods/", data, format="json")


@pytest.fixture
def first(direction):  # noqa: F811
    return period(direction, "1re heure", "07:30", "08:30").json()["id"]


@pytest.fixture
def second(direction):  # noqa: F811
    return period(direction, "2e heure", "08:30", "09:30").json()["id"]


@pytest.fixture
def room(direction):  # noqa: F811
    return direction.post(f"{URL}rooms/", {"name": "Salle 6"}, format="json").json()["id"]


def place(client, subject, slot, day=1, **fields):  # noqa: F811
    data = {"subject": str(subject.id), "period": slot, "day": day, **fields}
    return client.post(f"{URL}entries/", data, format="json")


def change(client, entry, date, kind, **fields):
    data = {"entry": entry, "date": str(date), "kind": kind, **fields}
    return client.post(f"{URL}changes/", data, format="json")


def week(client, day=MONDAY, url=f"{URL}week/", **scope):
    response = client.get(url, {"date": str(day), **scope})
    assert response.status_code == 200, response.content
    return response.json()


def statuses(body):
    return [(row["date"][-2:], row["status"]) for row in body["lessons"]]


def refused(response, code):
    assert (response.status_code, response.json()["code"]) == (409, code), response.content


def test_settings(direction, first):  # noqa: F811
    refused(period(direction, "Trop tôt", "08:00", "09:00"), "period_overlap")
    assert period(direction, "Inverse", "10:00", "09:00").status_code == 400
    assert period(direction, "Récréation", "08:30", "09:00", is_break=True).status_code == 201
    direction.post(f"{URL}rooms/", {"name": "Salle 1", "capacity": 40}, format="json")
    again = direction.post(f"{URL}rooms/", {"name": "salle 1"}, format="json")
    assert again.status_code == 400
    body = direction.get(f"{URL}settings/").json()
    assert body["school_days"] == [1, 2, 3, 4, 5]
    assert [row["start_time"] for row in body["periods"]] == ["07:30", "08:30"]
    assert [(row["name"], row["usual_classroom"]) for row in body["rooms"]] == [("Salle 1", None)]
    days = {"school_days": [6, 1, 2]}
    assert direction.patch(f"{URL}settings/", days, format="json").json()["school_days"] == [
        1,
        2,
        6,
    ]
    assert (
        direction.patch(f"{URL}settings/", {"school_days": [8]}, format="json").status_code == 400
    )


def test_what_is_used_is_protected(direction, subject, first, second, room):  # noqa: F811
    assert place(direction, subject, first, room=room).status_code == 201
    listed = direction.get(f"{URL}settings/").json()["rooms"][0]
    assert listed["usual_classroom"] == subject.classroom.name
    refused(direction.delete(f"{URL}periods/{first}/"), "period_has_lessons")
    detail = f"{URL}periods/{first}/"
    refused(direction.patch(detail, {"is_break": True}, format="json"), "period_has_lessons")
    off = {"is_active": False}
    refused(direction.patch(f"{URL}rooms/{room}/", off, format="json"), "room_has_lessons")
    no_monday = {"school_days": [2, 3]}
    refused(direction.patch(f"{URL}settings/", no_monday, format="json"), "day_has_lessons")
    deleted = direction.delete(f"/api/subjects/{subject.id}/")
    refused(deleted, "subject_has_lessons")
    assert direction.delete(f"{URL}periods/{second}/").status_code == 204


def test_nobody_is_in_two_places(direction, school, subject, first, second, room):  # noqa: F811
    created = place(direction, subject, first, room=room)
    assert created.status_code == 201
    assert created.json()["teacher_name"] == str(subject.teacher)
    refused(place(direction, subject, first), "classroom_busy")

    other = make_classroom(school, "CM1")
    same_teacher = make_subject(other, _assigned(other, subject.teacher), "Français")
    busy = place(direction, same_teacher, first)
    refused(busy, "teacher_busy")
    assert f"{subject.teacher} a déjà cours avec la classe {subject.classroom.name}" in str(
        busy.json()["detail"]
    )
    free_teacher = make_subject(other, make_teacher(other, "EN"), "English")
    refused(place(direction, free_teacher, first, room=room), "room_busy")
    assert place(direction, free_teacher, first).status_code == 201
    assert place(direction, same_teacher, second, room=room).status_code == 201


def _assigned(classroom, teacher):  # noqa: F811
    ClassroomTeacherFactory(classroom=classroom, teacher=teacher, section=teacher.language_section)
    return teacher


def test_a_lesson_needs_a_school_day_and_a_working_period(direction, subject, first):  # noqa: F811
    assert "day" in place(direction, subject, first, day=6).json()
    pause = period(direction, "Pause", "12:00", "13:00", is_break=True).json()["id"]
    assert "period" in place(direction, subject, pause).json()
    foreign = Period.objects.create(
        school=SchoolFactory(), name="X", start_time="07:30", end_time="08:30"
    )
    assert "period" in place(direction, subject, str(foreign.id)).json()


def test_replacing_the_teacher_moves_the_lessons(direction, school, subject, first):  # noqa: F811
    place(direction, subject, first)
    other = make_classroom(school, "CM1")
    newcomer = make_teacher(other)
    place(direction, make_subject(other, newcomer, "Français"), first)
    link = subject.classroom.classroom_teachers.get()
    url = f"/api/classrooms/{subject.classroom_id}/teachers/{link.id}/replace/"
    body = {"teacher": str(newcomer.id)}
    refused(direction.post(url, body, format="json"), "teacher_busy")
    TimetableEntry.objects.exclude(subject=subject).delete()
    assert direction.post(url, body, format="json").status_code == 200
    assert TimetableEntry.objects.get().teacher == newcomer


def test_cancel_then_undo(direction, subject, first):  # noqa: F811
    entry = place(direction, subject, first).json()["id"]
    scope = {"classroom": str(subject.classroom_id)}
    assert "date" in change(direction, entry, TUESDAY, "CANCELLED").json()
    done = change(direction, entry, MONDAY, "CANCELLED", reason="Malade")
    assert done.status_code == 201, done.content
    assert "date" in change(direction, entry, MONDAY, "CANCELLED").json()

    lesson = week(direction, **scope)["lessons"][0]
    assert (lesson["status"], lesson["reason"]) == ("CANCELLED", "Malade")
    next_week = MONDAY + datetime.timedelta(days=7)
    assert statuses(week(direction, next_week, **scope)) == [("18", "PLANNED")]
    # Le motif peut parler de santé : le journal ne le garde pas.
    assert "Malade" not in str(AuditLog.objects.get(action="change_lesson").metadata)

    assert direction.delete(f"{URL}changes/{lesson['change']}/").status_code == 204
    assert statuses(week(direction, **scope)) == [("11", "PLANNED")]


def test_move(direction, subject, first, second, room):  # noqa: F811
    entry = place(direction, subject, first, room=room).json()["id"]
    place(direction, subject, second, day=2)
    to = {"new_date": str(TUESDAY), "new_period": second}
    refused(change(direction, entry, MONDAY, "MOVED", **to), "classroom_busy")
    assert "new_period" in change(direction, entry, MONDAY, "MOVED").json()
    to["new_period"] = first
    assert change(direction, entry, MONDAY, "MOVED", **to).status_code == 201
    body = week(direction, classroom=str(subject.classroom_id))
    assert statuses(body) == [("11", "MOVED_AWAY"), ("12", "MOVED_HERE"), ("12", "PLANNED")]
    away, here, _planned = body["lessons"]
    assert (away["other_date"], away["other_time"]) == (str(TUESDAY), "07:30")
    assert (here["other_date"], here["room_name"]) == (str(MONDAY), "Salle 6")
    # Un nouveau cours de chaque semaine tomberait sur le cours déplacé.
    if datetime.date.today() <= TUESDAY:
        refused(place(direction, subject, first, day=2), "classroom_busy")


def test_replace_then_the_place_is_taken(direction, school, subject, first):  # noqa: F811
    entry = place(direction, subject, first).json()["id"]
    other = make_classroom(school, "CM1")
    colleague = make_teacher(other)
    theirs = place(direction, make_subject(other, colleague, "Français"), first).json()["id"]
    by = {"substitute": str(colleague.id)}
    refused(change(direction, entry, MONDAY, "REPLACED", **by), "teacher_busy")
    own = {"substitute": str(subject.teacher_id)}
    assert "substitute" in change(direction, entry, MONDAY, "REPLACED", **own).json()

    change(direction, theirs, MONDAY, "CANCELLED")
    assert change(direction, entry, MONDAY, "REPLACED", **by).status_code == 201
    # Le collègue est pris : son propre cours ne peut plus être rétabli.
    undo = TimetableChange.objects.get(entry=theirs)
    refused(direction.delete(f"{URL}changes/{undo.id}/"), "teacher_busy")

    mine = week(direction, teacher=str(colleague.id))["lessons"]
    assert [row["status"] for row in mine] == ["CANCELLED", "REPLACED"] or [
        row["status"] for row in mine
    ] == ["REPLACED", "CANCELLED"]


def test_teacher_and_parent_views(auth_client, direction, school, subject, first):  # noqa: F811
    entry = place(direction, subject, first).json()["id"]
    other = make_classroom(school, "CM1")
    colleague = make_teacher(other)
    change(direction, entry, MONDAY, "REPLACED", substitute=str(colleague.id), reason="Privé")

    lesson = week(auth_client(colleague.user), url=f"{URL}mine/")["lessons"][0]
    assert (lesson["is_substitute"], lesson["classroom_name"]) == (True, subject.classroom.name)
    absent = week(auth_client(subject.teacher.user), url=f"{URL}mine/")["lessons"][0]
    assert (absent["is_substitute"], absent["substitute_name"]) == (False, str(colleague))

    child = make_student(subject.classroom)
    parent = auth_client(make_parent(child))  # offre Starter : consultation permise
    seen = week(parent, url=f"/api/parent/children/{child.id}/timetable/")
    assert statuses(seen) == [("11", "REPLACED")]
    for body in (lesson, absent, seen["lessons"][0]):
        assert not {"reason", "change", "changed_by_name"} & set(body)
    stranger = make_student(other)
    foreign = parent.get(f"/api/parent/children/{stranger.id}/timetable/")
    assert foreign.status_code == 404


def test_rights(auth_client, school, subject, first):  # noqa: F811
    entry = TimetableEntry.objects.create(
        school=school,
        academic_year=subject.classroom.academic_year,
        classroom=subject.classroom,
        subject=subject,
        teacher=subject.teacher,
        day=1,
        period_id=first,
    )
    routes = [
        ("get", "settings/"),
        ("patch", "settings/"),
        ("post", "periods/"),
        ("delete", f"periods/{first}/"),
        ("post", "rooms/"),
        ("get", "entries/"),
        ("post", "entries/"),
        ("patch", f"entries/{entry.id}/"),
        ("delete", f"entries/{entry.id}/"),
        ("get", "week/"),
        ("post", "changes/"),
    ]
    for role in ("TEACHER", "PARENT", "CASHIER"):
        client = auth_client(UserFactory(school=school, role=role))
        for method, path in routes:
            assert getattr(client, method)(f"{URL}{path}").status_code == 403, (role, path)
        expected = 200 if role == "TEACHER" else 403
        assert client.get(f"{URL}mine/").status_code == expected
    stranger = auth_client(UserFactory(school=SchoolFactory()))
    assert stranger.delete(f"{URL}entries/{entry.id}/").status_code == 404
    assert stranger.get(f"{URL}week/", {"classroom": entry.classroom_id}).status_code == 400


def test_an_archived_year_is_closed(direction, subject, first):  # noqa: F811
    entry = place(direction, subject, first).json()["id"]
    year = subject.classroom.academic_year
    year.is_active, year.is_archived = False, True
    year.save()
    refused(place(direction, subject, first, day=2), "year_archived")
    refused(direction.delete(f"{URL}entries/{entry}/"), "year_archived")


def test_a_full_week_is_read_in_few_queries(
    direction,  # noqa: F811
    subject,  # noqa: F811
    first,
    second,
    django_assert_max_num_queries,
):
    for day in range(1, 6):
        place(direction, subject, first, day=day)
        place(direction, subject, second, day=day)
    with django_assert_max_num_queries(9):
        assert len(week(direction, classroom=str(subject.classroom_id))["lessons"]) == 10
