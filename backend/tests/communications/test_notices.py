"""Mots aux parents : validation, visibilité, notifications."""

import datetime

import pytest
from rest_framework.exceptions import NotFound

from apps.academics.models import Classroom
from apps.communications.api.notice_services import _lock
from apps.communications.models import Notification, SchoolNotice
from apps.core.models import AuditLog
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import SuperAdminFactory, UserFactory
from tests.finance.payment_helpers import make_parent
from tests.grades.grade_helpers import make_teacher

from .helpers import NOTICES, NOTIFICATIONS, listed, review, write

pytestmark = pytest.mark.django_db


def edit(client, notice, **fields):
    return client.patch(f"{NOTICES}{notice['id']}/", fields, format="json")


def remove(client, notice):
    return client.delete(f"{NOTICES}{notice['id']}/")


def day(offset):
    return (datetime.date.today() + datetime.timedelta(days=offset)).isoformat()


def notified():
    return set(Notification.objects.values_list("user", flat=True))


@pytest.fixture
def pending(teacher, classroom):
    return write(teacher, classroom=str(classroom.id)).json()


def test_a_teacher_proposes_and_the_direction_publishes(
    teacher, direction, parent, parent_user, classroom, child, subject
):
    response = write(teacher, classroom=str(classroom.id), student=str(child.id))
    assert response.status_code == 201
    notice = response.json()
    assert (notice["status"], notice["published_at"]) == ("PENDING", None)
    assert notice["author_name"] == subject.teacher.user.get_full_name()
    assert (notice["classroom_name"], notice["recipients_count"]) == ("CP1", 1)
    assert notice["student_name"] == f"{child.first_name} {child.last_name}"
    assert listed(parent) == [] and notified() == set()

    published = review(direction, notice, "publish")
    assert published.status_code == 200
    assert published.json()["status"] == "PUBLISHED" and published.json()["published_at"]
    row = parent.get(NOTICES).json()["results"][0]
    assert (row["id"], row["recipients_count"]) == (notice["id"], None)
    assert notified() == {parent_user.id}
    notification = parent.get(NOTIFICATIONS).json()["results"][0]
    assert (notification["category"], notification["student_id"]) == ("GENERAL", str(child.id))
    assert "livre" not in notification["message"]


def test_the_direction_publishes_directly(direction, parent, parent_user):
    notice = write(direction, status="PENDING", author="x", school="x").json()
    assert (notice["status"], notice["author_name"]) == ("PUBLISHED", None)
    assert listed(parent) == [notice["id"]]
    assert notified() == {parent_user.id}


def test_a_superadmin_acts_as_the_direction(auth_client, school, parent):
    client = auth_client(SuperAdminFactory())
    client.credentials(**client._credentials, HTTP_X_SCHOOL_ID=str(school.id))
    notice = write(client).json()
    assert (notice["status"], notice["author_name"]) == ("PUBLISHED", None)
    assert listed(parent) == [notice["id"]]


def test_status_is_never_taken_from_the_request(teacher, classroom, pending):
    forged = write(teacher, classroom=str(classroom.id), status="PUBLISHED").json()
    assert forged["status"] == "PENDING"
    assert edit(teacher, pending, status="PUBLISHED").json()["status"] == "PENDING"
    assert not SchoolNotice.objects.filter(published_at__isnull=False).exists()


def test_who_sees_a_published_notice(
    direction, auth_client, parent, other_parent, school, students, classroom
):
    outsider = auth_client(make_parent(make_student(make_classroom(school, "CE1"))))
    whole = write(direction).json()["id"]
    group = write(direction, classroom=str(classroom.id)).json()["id"]
    single = write(direction, classroom=str(classroom.id), student=str(students[0].id)).json()["id"]
    assert listed(parent) == [single, group, whole]
    assert listed(other_parent) == [group, whole]
    assert listed(outsider) == [whole]
    # Un parent de plusieurs enfants reçoit chaque mot une seule fois.
    assert listed(parent, status="PENDING") == []


def test_rejected_then_corrected(teacher, direction, parent, pending):
    rejected = review(direction, pending, "reject", reason="Trop sec").json()
    assert (rejected["status"], rejected["rejection_reason"]) == ("REJECTED", "Trop sec")
    assert listed(parent) == []
    seen = teacher.get(NOTICES).json()["results"][0]
    assert seen["rejection_reason"] == "Trop sec"
    corrected = edit(teacher, pending, message="Merci d'apporter le livre.").json()
    assert (corrected["status"], corrected["rejection_reason"]) == ("PENDING", None)
    assert review(direction, corrected, "publish").status_code == 200
    assert parent.get(NOTICES).json()["results"][0]["rejection_reason"] is None


def test_only_the_text_that_was_read_is_published(teacher, direction, parent, pending):
    edit(teacher, pending, message="Autre texte")
    for action in ("publish", "reject"):
        response = review(direction, pending, action, reason="Non")
        assert (response.status_code, response.json()["code"]) == (409, "notice_changed")
    assert listed(parent) == []
    assert direction.post(f"{NOTICES}{pending['id']}/publish/", {}).status_code == 400
    current = direction.get(NOTICES).json()["results"][0]
    published = review(direction, current, "publish").json()
    assert review(direction, published, "publish").status_code == 409
    assert review(direction, published, "reject", reason="Non").status_code == 409


@pytest.mark.parametrize("reason", ["", "   ", "x" * 201, None])
def test_a_reason_is_required(direction, pending, reason):
    response = review(direction, pending, "reject", reason=reason)
    assert (response.status_code, list(response.json())) == (400, ["reason"])


def test_a_teacher_no_longer_touches_a_published_notice(teacher, direction, pending):
    review(direction, pending, "publish")
    for response in (edit(teacher, pending, message="Autre"), remove(teacher, pending)):
        assert (response.status_code, response.json()["code"]) == (409, "notice_already_published")
    changed = edit(direction, pending, message="Corrigé").json()
    assert (changed["status"], changed["message"]) == ("PUBLISHED", "Corrigé")
    assert remove(direction, pending).status_code == 204
    assert not Notification.objects.exists()


def test_a_teacher_only_has_own_notices(auth_client, classroom, direction, pending):
    write(direction)
    colleague = auth_client(make_teacher(classroom, "EN").user)
    assert listed(colleague) == []
    assert edit(colleague, pending, message="Autre").status_code == 404
    assert remove(colleague, pending).status_code == 404


def test_targets(teacher, direction, school, classroom, students):
    other = make_classroom(school, "CE1")
    stranger = make_student(other)
    here = str(classroom.id)
    cases = [
        (teacher, {}, "classroom"),
        (teacher, {"classroom": str(other.id)}, "classroom"),
        (teacher, {"classroom": here, "student": str(stranger.id)}, "student"),
        (direction, {"student": str(stranger.id)}, "classroom"),
        (direction, {"classroom": here, "student": str(stranger.id)}, "student"),
        (direction, {"message": "x" * 301}, "message"),
        (direction, {"message": "  "}, "message"),
        (direction, {"visible_until": "31/12/2026"}, "visible_until"),
        (direction, {"visible_until": day(-2)}, "visible_until"),
        (direction, {"classroom": "1' OR '1'='1"}, "classroom"),
    ]
    for client, fields, error in cases:
        response = write(client, **fields)
        assert (response.status_code, list(response.json())) == (400, [error]), fields
    assert not SchoolNotice.objects.exists()


def test_a_teacher_cannot_retarget_outside_own_classes(teacher, school, pending):
    other = make_classroom(school, "CE1")
    for fields in ({"classroom": str(other.id)}, {"classroom": None}):
        assert edit(teacher, pending, **fields).status_code == 400


def test_expiry(teacher, direction, parent, classroom):
    last_day = write(direction, visible_until=day(1)).json()
    assert (last_day["is_expired"], listed(parent)) == (False, [last_day["id"]])
    assert edit(direction, last_day, visible_until=day(-2)).json()["is_expired"] is True
    assert listed(parent) == []
    proposed = write(teacher, classroom=str(classroom.id), visible_until=day(1)).json()
    SchoolNotice.objects.filter(pk=proposed["id"]).update(visible_until=day(-2))
    response = review(direction, proposed, "publish")
    assert (response.status_code, response.json()["code"]) == (400, "notice_expired")


def test_retargeting_follows_the_recipients(
    direction, parent_user, students, classroom, other_parent
):
    other = students[1].student_guardians.last().guardian.user
    notice = write(direction, classroom=str(classroom.id), student=str(students[0].id)).json()
    assert notified() == {parent_user.id}
    edit(direction, notice, student=str(students[1].id))
    assert notified() == {other.id}
    edit(direction, notice, student=None)
    assert notified() == {parent_user.id, other.id}
    assert Notification.objects.count() == 2


def test_recipients_are_active_accounts_only(direction, students, classroom, parent_user):
    make_student(classroom)  # tuteur sans compte
    closed = make_parent(students[1])
    closed.is_active = False
    closed.save()
    gone = make_parent(students[2])
    students[2].is_active = False
    students[2].save()
    assert write(direction).json()["recipients_count"] == 1
    assert gone.id not in notified()


def test_notices_of_a_deleted_class(direction, school):
    empty = make_classroom(school, "CE1")
    write(direction, classroom=str(empty.id))
    response = direction.delete(f"/api/academics/classrooms/{empty.id}/")
    assert response.status_code == 204
    assert not Classroom.objects.filter(pk=empty.pk).exists()
    assert not SchoolNotice.objects.exists()


def test_everything_is_audited(teacher, direction, pending, classroom):
    changed = edit(teacher, pending, message="Texte privé").json()
    refused = review(direction, changed, "reject", reason="motif privé").json()
    review(direction, refused, "publish")
    remove(direction, pending)
    logs = AuditLog.objects.filter(entity_type="SchoolNotice").order_by("created_at")
    assert [log.action.split("_")[0] for log in logs] == [
        "create",
        "update",
        "reject",
        "publish",
        "delete",
    ]
    assert all("privé" not in str(log.metadata) for log in logs)
    assert logs.last().metadata["classroom"] == str(classroom.id)


def test_queries_do_not_grow(direction, parent, students, classroom, django_assert_max_num_queries):
    for student in students * 4:
        write(direction, classroom=str(classroom.id), student=str(student.id))
        write(direction)
    with django_assert_max_num_queries(6):
        assert direction.get(NOTICES).json()["count"] == 24
    with django_assert_max_num_queries(5):
        assert parent.get(NOTICES).json()["count"] == 16


def test_a_deleted_notice_is_not_found(direction, pending):

    notice = SchoolNotice.objects.get()
    remove(direction, pending)
    with pytest.raises(NotFound):
        _lock(notice)
    assert str(notice) == notice.message


def test_teacher_accounts_without_a_class(auth_client, school, classroom):
    client = auth_client(UserFactory(school=school, role="TEACHER"))
    assert write(client, classroom=str(classroom.id)).status_code == 400
