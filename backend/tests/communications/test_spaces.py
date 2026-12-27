"""Un parent qui enseigne : un seul compte, deux espaces, jamais mélangés."""

import pytest

from apps.accounts.models import SchoolAccess, User
from apps.communications.models import Notification
from tests.academics.student_helpers import make_classroom
from tests.academics.teacher_school_helpers import REQUESTS as TEACHER_REQUESTS
from tests.academics.teacher_school_helpers import TEACHERS, hire, teach
from tests.conftest import login
from tests.factories import UserFactory

from .helpers import CHILDREN
from .schools_helpers import (
    REQUESTS,
    USERS,
    add_child_elsewhere,
    client_of,
    invite,
    second_school,
)

pytestmark = [pytest.mark.django_db, pytest.mark.usefixtures("enforced")]

SPACES = "/api/spaces/"
ME = "/api/auth/me/"
CLASSROOMS = "/api/academics/classrooms/"
PROFILE = "/api/parent/profile/"
PARENT, TEACHER = {"X-Space": "PARENT"}, {"X-Space": "TEACHER"}


@pytest.fixture
def elsewhere():
    return second_school(name="Les Lauriers")


@pytest.fixture
def user(school, elsewhere):
    """Enseigne dans sa première école ; un enfant dans la seconde."""
    user = UserFactory(school=school, role="TEACHER", first_name="Esther", last_name="Tchoumi")
    teach(user, make_classroom(school, "CP1"))
    add_child_elsewhere(user, elsewhere[2], first_name="Aline", last_name="Fouda")
    return user


def session(client, **headers):
    body = client.get(ME, headers=headers).json()
    return body["user"]["role"], body["school"]["name"], body["spaces"], body["pending_spaces"]


def test_each_space_gives_its_own_rights_only(user, school):
    client = client_of(user)
    both = ["TEACHER", "PARENT"]
    assert session(client) == ("TEACHER", school.name, both, [])
    assert session(client, **PARENT) == ("PARENT", "Les Lauriers", both, [])
    assert client.get(CHILDREN, headers=PARENT).json()["results"][0]["first_name"] == "Aline"
    assert client.get(CHILDREN, headers=TEACHER).status_code == 403
    assert client.get(CLASSROOMS, headers=TEACHER).json()["count"] == 1
    assert client.get(CLASSROOMS, headers=PARENT).status_code == 403


def test_a_space_never_opens_the_schools_of_the_other(user, school, elsewhere):
    client = client_of(user)
    for space, foreign in ((TEACHER, elsewhere[0]), (PARENT, school)):
        headers = {**space, "X-School-Id": str(foreign.pk)}
        assert client.get("/api/school-settings/", headers=headers).status_code == 404


def test_login_opens_a_space_and_lists_both(user, api_client):
    body = login(api_client, user.email).json()
    assert (body["user"]["role"], body["spaces"]) == ("TEACHER", ["TEACHER", "PARENT"])


@pytest.mark.parametrize("space", ["PARENT", "SCHOOL_ADMIN", "SUPER_ADMIN", "x"])
def test_the_header_never_gives_a_new_right(school, space):
    client = client_of(UserFactory(school=school, role="TEACHER"))
    for path in (ME, CLASSROOMS, CHILDREN):
        assert client.get(path, headers={"X-Space": space}).status_code == 403


def test_the_header_gives_nothing_to_the_staff_either(direction):
    assert direction.get(ME, headers=TEACHER).status_code == 403
    body = direction.get(ME).json()
    assert (body["user"]["role"], body["spaces"]) == ("SCHOOL_ADMIN", ["SCHOOL_ADMIN"])
    assert body["pending_spaces"] == []


def test_the_choice_page(user, school, elsewhere):
    fields = {"user": user, "category": "GENERAL", "title": "Réunion", "message": "Vendredi"}
    Notification.objects.create(school=elsewhere[0], event="1", **fields)
    Notification.objects.create(school=elsewhere[0], event="2", read_at=user.date_joined, **fields)
    other = second_school(name="Horizon")
    hire(other[1], user.email)
    invite(other[1], other[2], user.email)
    # Un espace qui n'existe pas n'empêche pas de choisir.
    body = client_of(user).get(SPACES, headers={"X-Space": "x"}).json()
    (child,) = body["parent"]["children"]
    assert (child["first_name"], child["classroom_name"]) == ("Aline", "CM2")
    assert body["parent"]["unread_count"] == 1
    (post,) = body["posts"]
    assert (post["role"], post["school"]["name"]) == ("TEACHER", school.name)
    requests = {row["role"]: row for row in body["requests"]}
    assert requests["TEACHER"]["student_names"] == []
    assert requests["PARENT"]["student_names"] == ["Junior T."]
    assert {row["school_name"] for row in body["requests"]} == {"Horizon"}


def test_a_teacher_accepts_a_first_parent_space(school, elsewhere):
    user = UserFactory(school=school, role="TEACHER")
    assert invite(elsewhere[1], elsewhere[2], user.email).status_code == 201
    client = client_of(user)
    assert session(client)[2:] == (["TEACHER"], ["PARENT"])
    assert client.get(ME, headers=PARENT).status_code == 403
    body = client.get(SPACES).json()
    assert body["parent"] is None
    path = f"{REQUESTS}{body['requests'][0]['id']}/accept/"
    assert client.post(path).json() == {"ok": True}
    assert session(client, **PARENT)[:2] == ("PARENT", "Les Lauriers")
    assert len(client.get(CHILDREN, headers=PARENT).json()["results"]) == 1


def test_a_request_only_answers_on_its_own_route(school, elsewhere):
    user = UserFactory(school=school, role="TEACHER")
    invite(elsewhere[1], elsewhere[2], user.email)
    client = client_of(user)
    request = client.get(SPACES).json()["requests"][0]["id"]
    for action in ("accept", "refuse"):
        assert client.post(f"{TEACHER_REQUESTS}{request}/{action}/").status_code == 404


def test_same_school_still_asks_and_a_refusal_keeps_the_other_space(parent_user, direction):
    hired = hire(direction, parent_user.email).json()
    client = client_of(parent_user)
    assert session(client)[2:] == (["PARENT"], ["TEACHER"])
    (request,) = client.get(SPACES).json()["requests"]
    assert client.post(f"{TEACHER_REQUESTS}{request['id']}/refuse/").json() == {"ok": True}
    assert session(client)[2:] == (["PARENT"], [])
    assert direction.get(f"{TEACHERS}{hired['id']}/").json()["user"] is None
    assert len(client.get(CHILDREN).json()["results"]) == 1


def test_a_school_only_takes_back_the_space_it_gave(parent_user, direction):
    """Parent et enseignant dans la même école : quitter son poste ne ferme pas l'autre."""
    hired = hire(direction, parent_user.email).json()
    SchoolAccess.objects.filter(status="PENDING").update(status="ACCEPTED")
    client = client_of(parent_user)
    assert client.get(CLASSROOMS, headers=TEACHER).status_code == 200
    changes = {"is_active": False, "deactivate_account": True}
    teacher = direction.patch(f"{TEACHERS}{hired['id']}/", changes, format="json").json()
    assert teacher["account_is_active"] is False
    assert client.get(CLASSROOMS, headers=TEACHER).status_code == 403
    assert len(client.get(CHILDREN).json()["results"]) == 1
    account = f"{USERS}{parent_user.pk}/"
    assert direction.get(account).json()["is_active"] is True
    # Depuis la page des comptes, la direction coupe tout ce que l'école a donné.
    assert direction.post(f"{account}deactivate/").json()["is_active"] is False
    assert User.objects.get(pk=parent_user.pk).is_active is False


def test_the_accounts_page_shows_only_the_roles_given_here(user, school, direction, elsewhere):
    path = f"{USERS}{user.pk}/"
    here, there = direction.get(path).json(), elsewhere[1].get(path).json()
    assert (here["role"], here["roles"]) == ("TEACHER", ["TEACHER"])
    assert (there["role"], there["roles"]) == ("PARENT", ["PARENT"])
    assert elsewhere[1].get(USERS, {"role": "TEACHER"}).json()["count"] == 0
    assert elsewhere[1].get(USERS, {"role": "PARENT"}).json()["count"] == 1
    hire(elsewhere[1], user.email)
    assert elsewhere[1].get(path).json()["roles"] == ["TEACHER", "PARENT"]
    assert elsewhere[1].get(USERS, {"role": "TEACHER"}).json()["count"] == 1
    refused = elsewhere[1].patch(path, {"role": "CASHIER"}, format="json")
    assert refused.json()["code"] == "role_linked_to_profile"


def test_the_other_role_cannot_be_guessed(user, elsewhere):
    """Une école saisit l'adresse d'un parent d'ailleurs : même réponse qu'une adresse neuve."""
    witness = second_school(name="Témoin")
    parent = UserFactory(school=elsewhere[0], role="PARENT")
    known = hire(witness[1], parent.email).json()
    fresh = hire(witness[1], "nouveau@ecole.test").json()
    ignored = ("id", "user", "email", "created_at", "updated_at")
    for body in (known, fresh):
        for key in ignored:
            body.pop(key, None)
    assert known == fresh


def test_editing_the_profile_never_changes_the_account_role(user):
    client = client_of(user)
    response = client.patch(PROFILE, {"first_name": "Estelle"}, format="json", headers=PARENT)
    assert response.status_code == 200, response.json()
    account = User.objects.get(pk=user.pk)
    assert (account.first_name, account.role) == ("Estelle", "TEACHER")


def test_a_notice_is_signed_by_a_teacher_first_known_as_a_parent(parent_user, direction, classroom):
    teach(parent_user, classroom)
    data = {"message": "Sortie vendredi", "classroom": str(classroom.pk)}
    client = client_of(parent_user)
    sent = client.post("/api/school-notices/", data, format="json", headers=TEACHER)
    assert sent.status_code == 201, sent.json()
    (row,) = direction.get("/api/school-notices/").json()["results"]
    assert row["author_name"] == parent_user.get_full_name()


def test_signing_out_ignores_a_withdrawn_space(school, elsewhere):
    client = client_of(UserFactory(school=school, role="TEACHER"))
    headers = {**PARENT, "Origin": "http://localhost:3000"}
    assert client.post("/api/auth/logout/", headers=headers).status_code == 204
