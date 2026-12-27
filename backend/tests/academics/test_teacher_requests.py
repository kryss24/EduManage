"""Rattachement d'un enseignant connu ailleurs : il décide, l'école n'apprend rien."""

import pytest

from apps.accounts.models import SchoolAccess, User
from apps.core.models import AuditLog
from tests.communications.schools_helpers import client_of, second_school
from tests.conftest import login
from tests.factories import TeacherFactory, UserFactory

from .student_helpers import make_classroom
from .teacher_school_helpers import (
    REQUESTS,
    SCHOOLS,
    TEACHERS,
    USERS,
    answer,
    hire,
    pending_request,
    teach,
)

pytestmark = [pytest.mark.django_db, pytest.mark.usefixtures("enforced")]
CLASSROOMS = "/api/academics/classrooms/"
GENERATED = {"id", "user", "created_at", "updated_at", "date_joined"}


@pytest.fixture
def user(school):
    user = UserFactory(school=school, role="TEACHER", first_name="Paul", last_name="Zang")
    teach(user, make_classroom(school, "CP1"))
    return user


@pytest.fixture
def elsewhere():
    return second_school(name="Les Lauriers")


@pytest.fixture
def invited(user, elsewhere, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        response = hire(elsewhere[1], user.email)
    assert response.status_code == 201, response.json()
    return response.json()


@pytest.fixture
def direction(school):
    return client_of(UserFactory(school=school, role="SCHOOL_ADMIN"))


def seen_by(direction, school, email):
    """Tout ce que la direction peut lire après avoir saisi cette adresse."""

    def clean(row):
        text = str({key: value for key, value in row.items() if key not in GENERATED})
        return text.replace(email, "@").replace(str(school.pk), "école")

    created = hire(direction, email).json()
    account = f"{USERS}{created['user']}/"
    seen = [
        clean(created),
        clean(direction.get(f"{TEACHERS}{created['id']}/").json()),
        clean(direction.get(account).json()),
        [clean(row) for row in direction.get(USERS, {"role": "TEACHER"}).json()["results"]],
        direction.post(f"{account}reset-password/").json(),
        clean(direction.patch(account, {"phone": "+237 655443322"}, format="json").json()),
        direction.patch(account, {"role": "CASHIER"}, format="json").json()["code"],
        clean(direction.post(f"{account}deactivate/").json()),
        clean(direction.get(f"{TEACHERS}{created['id']}/").json()),
        clean(direction.post(f"{account}activate/").json()),
        direction.delete(f"{TEACHERS}{created['id']}/").status_code,
        clean(direction.get(account).json()),
    ]
    logs = AuditLog.objects.filter(school=school).exclude(action="login_success")
    logs = logs.order_by("created_at", "id")
    return [*seen, list(logs.values("action", "metadata"))]


def test_the_school_cannot_tell_a_known_address_from_a_new_one(user, elsewhere):
    known = seen_by(elsewhere[1], elsewhere[0], user.email)
    witness = second_school(name="Témoin")
    fresh = seen_by(witness[1], witness[0], "nouveau@ecole.test")
    assert known == fresh
    assert user.last_name not in str(known)


def test_nothing_is_shared_before_the_agreement(user, school, invited, elsewhere):
    client = client_of(user)
    body = client.get(SCHOOLS).json()
    assert [row["name"] for row in body["results"]] == [school.name]
    (request,) = body["requests"]
    assert request.keys() == {"id", "school_name", "created_at"}
    assert request["school_name"] == "Les Lauriers"
    assert client_of(user, elsewhere[0]).get(CLASSROOMS).status_code == 404


def test_the_teacher_is_told_by_email(user, school, invited, mailoutbox):
    (message,) = mailoutbox
    assert message.to == [user.email]
    assert message.subject == "Une école souhaite vous compter parmi ses enseignants"
    assert "Les Lauriers" in message.body and "enseignants" in message.body
    assert "élèves" not in message.body and school.name not in message.body


def test_accept(user, invited, elsewhere):
    client = client_of(user)
    request = pending_request(client)
    assert answer(client, request["id"], "accept").json() == {"ok": True}
    body = client.get(SCHOOLS).json()
    assert (len(body["results"]), body["requests"]) == (2, [])
    assert client_of(user, elsewhere[0]).get(CLASSROOMS).status_code == 200
    assert AuditLog.objects.get(action="accept_school_access").school_id == elsewhere[0].pk
    for action in ("accept", "refuse"):
        assert answer(client, request["id"], action).status_code == 404


def test_refuse(user, invited, elsewhere):
    client = client_of(user)
    assert answer(client, pending_request(client)["id"], "refuse").json() == {"ok": True}
    body = client.get(SCHOOLS).json()
    assert (len(body["results"]), body["requests"]) == (1, [])
    record = elsewhere[1].get(f"{TEACHERS}{invited['id']}/").json()
    assert (record["user"], record["account_is_active"]) == (None, None)
    assert elsewhere[1].get(USERS, {"role": "TEACHER"}).json()["count"] == 0
    assert user.teacher_profiles.count() == 1


def test_only_the_owner_answers(user, invited, direction):
    request = pending_request(client_of(user))
    stranger = client_of(UserFactory(role="TEACHER"))
    for action in ("accept", "refuse"):
        assert answer(stranger, request["id"], action).status_code == 404
        assert direction.post(f"{REQUESTS}{request['id']}/{action}/").status_code == 404
    assert SchoolAccess.objects.get(pk=request["id"]).status == "PENDING"


def test_a_teacher_without_school_can_still_answer(user, invited, direction):
    direction.post(f"{USERS}{user.pk}/deactivate/")
    client = client_of(user)
    assert client.get("/api/auth/me/").json()["school"] is None
    assert client.get(CLASSROOMS).status_code == 403
    assert client.get(SCHOOLS).json()["results"] == []
    answer(client, pending_request(client)["id"], "accept")
    assert client.get(CLASSROOMS).status_code == 200


def test_refusing_the_last_school_closes_the_account(user, invited, direction, api_client):
    direction.post(f"{USERS}{user.pk}/deactivate/")
    client = client_of(user)
    answer(client, pending_request(client)["id"], "refuse")
    assert User.objects.get(pk=user.pk).is_active is False
    assert login(api_client, user.email).status_code == 401


def test_a_school_edits_its_view_never_the_account(user, invited, elsewhere):
    before = User.objects.values().get(pk=user.pk)
    path = f"{USERS}{user.pk}/"
    body = elsewhere[1].patch(path, {"first_name": "Lucas"}, format="json").json()
    assert body["first_name"] == "Lucas"
    assert User.objects.values().get(pk=user.pk) == before


def test_a_deleted_record_keeps_the_typed_name(user, invited, elsewhere):
    elsewhere[1].delete(f"{TEACHERS}{invited['id']}/")
    path = f"{USERS}{user.pk}/"
    assert elsewhere[1].get(path).json()["last_name"] == "Ewane"
    body = elsewhere[1].patch(path, {"last_name": "Ewané"}, format="json").json()
    assert body["last_name"] == "Ewané"


def test_the_same_person_has_one_record_per_school(user, invited, elsewhere):
    twin = hire(elsewhere[1], "autre@ecole.test", create_account=False).json()
    TeacherFactory._meta.model.objects.filter(pk=invited["id"]).update(email="libre@ecole.test")
    changes = {"email": user.email, "create_account": True}
    response = elsewhere[1].patch(f"{TEACHERS}{twin['id']}/", changes, format="json")
    assert response.status_code == 400 and "email" in response.json()
