"""Droits sur la validation des notes et isolation des écoles."""

import pytest

from apps.grades.models import ClassroomSequence, ReportCard
from tests.academics.student_helpers import make_classroom
from tests.factories import SuperAdminFactory, UserFactory

from .grade_helpers import make_sequence, make_teacher
from .workflow_helpers import (
    CARDS,
    WORKFLOW,
    act,
    publish,
    publish_all,
    send_back,
    submit,
    target,
    validate,
)

pytestmark = pytest.mark.django_db


@pytest.mark.parametrize(
    ("role", "read", "submitted", "decided"),
    [
        ("SCHOOL_ADMIN", 200, 200, 200),
        ("TEACHER", 200, 200, 403),
        ("PARENT", 403, 403, 403),
        ("CASHIER", 403, 403, 403),
    ],
)
def test_access_by_role(
    auth_client, school, direction, classroom, subject, sequence, complete,
    role, read, submitted, decided,
):  # fmt: skip
    user = subject.teacher.user if role == "TEACHER" else UserFactory(school=school, role=role)
    client = auth_client(user)
    params = target(classroom, sequence)
    assert client.get(WORKFLOW).status_code == read
    assert client.get(f"{WORKFLOW}detail/", params).status_code == read
    assert client.get(CARDS).status_code == read
    assert submit(client, classroom, sequence).status_code == submitted
    submit(direction, classroom, sequence)
    assert send_back(client, classroom, sequence).status_code == decided
    submit(direction, classroom, sequence)
    assert validate(client, classroom, sequence).status_code == decided
    validate(direction, classroom, sequence)
    assert publish(client, classroom, sequence).status_code == decided
    publish(direction, classroom, sequence)
    card = ReportCard.objects.first()
    assert client.get(f"{CARDS}{card.id}/").status_code == read


def test_anonymous_and_super_admin(api_client, auth_client, school, classroom, sequence, complete):
    assert api_client.get(WORKFLOW).status_code == 401
    assert submit(api_client, classroom, sequence).status_code == 401
    client = auth_client(SuperAdminFactory())
    assert client.get(WORKFLOW).status_code == 400
    headers = {"X-School-Id": str(school.id)}
    url, data = f"{WORKFLOW}submit/", target(classroom, sequence)
    assert client.post(url, data, format="json", headers=headers).status_code == 200


def test_teacher_limits(auth_client, school, classroom, sequence, complete):
    """404 hors de ses classes ; 403 sans matière dans la classe."""
    elsewhere = make_teacher(make_classroom(school, "CP2"))
    client = auth_client(elsewhere.user)
    assert submit(client, classroom, sequence).status_code == 404
    assert client.get(f"{WORKFLOW}detail/", target(classroom, sequence)).status_code == 404
    assert [r["classroom_name"] for r in client.get(WORKFLOW).json()["results"]] == ["CP2"]
    idle = auth_client(make_teacher(classroom, "EN").user)
    assert submit(idle, classroom, sequence).status_code == 403
    assert not ClassroomSequence.objects.exists()


def test_SEC_01_other_school(auth_client, direction, other_school, classroom, sequence, complete):
    publish_all(direction, classroom, sequence)
    outsider = auth_client(UserFactory(school=other_school))
    mine = make_classroom(other_school)
    my_sequence = make_sequence(mine.academic_year)
    for action in (submit, validate, send_back, publish):
        assert action(outsider, classroom, sequence).status_code == 404
        assert action(outsider, mine, sequence).status_code == 404
        assert action(outsider, classroom, my_sequence).status_code == 404
    assert outsider.get(f"{WORKFLOW}detail/", target(classroom, sequence)).status_code == 404
    assert outsider.get(WORKFLOW, {"classroom": classroom.id}).status_code == 404
    assert outsider.get(CARDS).json()["count"] == 0
    card = ReportCard.objects.first()
    assert outsider.get(f"{CARDS}{card.id}/").status_code == 404


def test_forged_fields_are_ignored(direction, other_school, classroom, sequence, complete):
    act(
        direction, "submit", classroom, sequence,
        school=str(other_school.id), status="PUBLISHED", submitted_at="1999-01-01T00:00:00Z",
    )  # fmt: skip
    state = ClassroomSequence.objects.get()
    assert (state.status, state.school) == ("SUBMITTED", classroom.school)
    assert state.submitted_at.year > 2000
