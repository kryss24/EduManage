"""Rattachement d'un compte existant : le parent décide, l'école n'apprend rien."""

import pytest

from apps.academics.models import Guardian
from apps.accounts.models import SchoolAccess, User
from apps.communications.audience import parents_by_student
from apps.core.models import AuditLog
from tests.academics.student_helpers import make_student
from tests.conftest import login
from tests.factories import SchoolFactory, UserFactory
from tests.finance.payment_helpers import make_parent

from .helpers import CHILDREN, ask
from .schools_helpers import (
    REQUESTS,
    SCHOOLS,
    USERS,
    add_child_elsewhere,
    answer,
    client_of,
    invite,
    pending_request,
    second_school,
)

pytestmark = [pytest.mark.django_db, pytest.mark.usefixtures("enforced")]

GENERATED = {"id", "matricule", "created_at", "updated_at", "guardian_id", "date_joined"}


@pytest.fixture
def elsewhere(school):
    return second_school(name="Les Lauriers")


@pytest.fixture
def invited(parent_user, elsewhere, django_capture_on_commit_callbacks):
    """Les Lauriers ont saisi l'adresse d'un parent déjà connu ailleurs."""
    with django_capture_on_commit_callbacks(execute=True):
        response = invite(elsewhere[1], elsewhere[2], parent_user.email)
    assert response.status_code == 201, response.json()
    return response.json()


@pytest.fixture
def family(parent_user):
    return client_of(parent_user)


def without_ids(value):
    if isinstance(value, dict):
        return {k: without_ids(v) for k, v in value.items() if k not in GENERATED}
    return [without_ids(item) for item in value] if isinstance(value, list) else value


def test_the_school_cannot_tell_a_known_address_from_a_new_one(parent_user, elsewhere):
    school, direction, classroom = elsewhere
    known = invite(direction, classroom, parent_user.email).json()
    users_known = direction.get(USERS, {"role": "PARENT"}).json()["results"]
    logs_known = list(
        AuditLog.objects.filter(school=school, action="create_user").values("action", "metadata")
    )
    other, other_direction, other_classroom = second_school(name="Témoin")
    fresh = invite(other_direction, other_classroom, "nouvelle@famille.test").json()
    users_fresh = other_direction.get(USERS, {"role": "PARENT"}).json()["results"]
    logs_fresh = list(
        AuditLog.objects.filter(school=other, action="create_user").values("action", "metadata")
    )

    def same(value, email, owner):
        return str(without_ids(value)).replace(email, "@").replace(str(owner.pk), "école")

    mail, new = parent_user.email, "nouvelle@famille.test"
    expected = same(fresh, new, other).replace(str(other_classroom.pk), str(classroom.pk))
    year, other_year = classroom.academic_year_id, other_classroom.academic_year_id
    labels = classroom.academic_year.label, other_classroom.academic_year.label
    expected = expected.replace(str(other_year), str(year)).replace(labels[1], labels[0])
    assert same(known, mail, school) == expected
    assert same(users_known, mail, school) == same(users_fresh, new, other)
    assert logs_known == logs_fresh
    # Le nom et le téléphone affichés sont ceux que cette école a saisis.
    (row,) = users_known
    assert (row["first_name"], row["phone"]) == ("Clairette", "+237 677889900")
    assert row["school"] == str(school.pk)
    detail = direction.get(f"{USERS}{row['id']}/").json()
    assert detail == row
    assert direction.get(USERS, {"search": parent_user.last_name}).json()["count"] == 0
    assert direction.post(f"{USERS}{row['id']}/reset-password/").status_code == 200


def test_nothing_is_shared_before_the_agreement(family, parent_user, invited, elsewhere):
    school = elsewhere[0]
    assert len(family.get(CHILDREN).json()["results"]) == 1
    body = family.get(SCHOOLS).json()
    assert [item["name"] for item in body["results"]] == [parent_user.school.name]
    (request,) = body["requests"]
    assert request.keys() == {"id", "school_name", "student_names", "created_at"}
    assert (request["school_name"], request["student_names"]) == ("Les Lauriers", ["Junior T."])
    assert ask(family, school=str(school.pk)).status_code == 400
    assert client_of(parent_user, school).get("/api/school-settings/").status_code == 404
    assert parents_by_student(school) == {}


def test_the_parent_is_told_by_email(parent_user, invited, mailoutbox):
    (message,) = mailoutbox
    assert message.to == [parent_user.email]
    assert "Les Lauriers" in message.body
    assert "Junior" not in message.body and parent_user.school.name not in message.body


def test_accept(family, parent_user, invited, elsewhere):
    request = pending_request(family)
    assert answer(family, request["id"], "accept").json() == {"ok": True}
    names = {row["first_name"] for row in family.get(CHILDREN).json()["results"]}
    assert "Junior" in names and len(names) == 2
    body = family.get(SCHOOLS).json()
    assert (len(body["results"]), body["requests"]) == (2, [])
    assert parents_by_student(elsewhere[0]) != {}
    assert AuditLog.objects.get(action="accept_school_access").school_id == elsewhere[0].pk
    assert answer(family, request["id"], "accept").status_code == 404
    assert answer(family, request["id"], "refuse").status_code == 404


def test_refuse(family, parent_user, invited, elsewhere):
    request = pending_request(family)
    assert answer(family, request["id"], "refuse").json() == {"ok": True}
    assert family.get(SCHOOLS).json()["requests"] == []
    assert parent_user.guardian_profiles.count() == 1
    assert Guardian.objects.get(school=elsewhere[0]).user is None
    assert elsewhere[1].get(USERS, {"role": "PARENT"}).json()["count"] == 0
    assert len(family.get(CHILDREN).json()["results"]) == 1


def test_only_the_owner_answers(family, invited, students):
    request = pending_request(family)
    stranger = client_of(make_parent(students[1]))
    for action in ("accept", "refuse"):
        assert answer(stranger, request["id"], action).status_code == 404
    assert stranger.get(SCHOOLS).json()["requests"] == []
    assert SchoolAccess.objects.get(pk=request["id"]).status == "PENDING"


def test_staff_cannot_reach_these_routes(direction, invited):
    assert direction.get(SCHOOLS).status_code == 403
    request = SchoolAccess.objects.get(status="PENDING")
    assert direction.post(f"{REQUESTS}{request.pk}/accept/").status_code == 403


def test_a_parent_without_school_can_still_answer(parent_user, invited, direction):
    direction.post(f"{USERS}{parent_user.pk}/deactivate/")
    family = client_of(parent_user)
    assert family.get("/api/auth/me/").json()["school"] is None
    assert family.get(CHILDREN).status_code == 403
    answer(family, pending_request(family)["id"], "accept")
    assert len(family.get(CHILDREN).json()["results"]) == 1


def test_a_closed_account_reopens_for_the_new_school_only(
    parent_user, direction, elsewhere, django_capture_on_commit_callbacks
):
    direction.post(f"{USERS}{parent_user.pk}/deactivate/")
    assert login(client_of(elsewhere[0].users.first()), parent_user.email).status_code == 401
    invite(elsewhere[1], elsewhere[2], parent_user.email)
    family = client_of(parent_user)
    assert family.get(SCHOOLS).json()["results"] == []
    answer(family, pending_request(family)["id"], "refuse")
    assert User.objects.get(pk=parent_user.pk).is_active is False


def test_a_withdrawn_request_disappears(family, parent_user, invited, elsewhere):
    elsewhere[1].post(f"{USERS}{parent_user.pk}/deactivate/")
    assert family.get(SCHOOLS).json()["requests"] == []
    assert len(family.get(CHILDREN).json()["results"]) == 1


def test_a_school_edits_its_record_never_the_account(parent_user, invited, elsewhere):
    before = User.objects.values().get(pk=parent_user.pk)
    changes = {"first_name": "Clara", "phone": "+237 655443322"}
    response = elsewhere[1].patch(f"{USERS}{parent_user.pk}/", changes, format="json")
    assert response.status_code == 200, response.json()
    assert (response.json()["first_name"], response.json()["phone"]) == ("Clara", "+237 655443322")
    assert User.objects.values().get(pk=parent_user.pk) == before
    refused = elsewhere[1].patch(f"{USERS}{parent_user.pk}/", {"role": "CASHIER"}, format="json")
    assert refused.json()["code"] == "role_linked_to_profile"


def test_the_first_school_cannot_change_the_role_of_a_shared_account(school, direction, elsewhere):
    """Sans fiche chez elle, rien d'autre ne l'arrêterait."""
    user = UserFactory(school=school, role="PARENT")
    add_child_elsewhere(user, elsewhere[2])
    refused = direction.patch(f"{USERS}{user.pk}/", {"role": "CASHIER"}, format="json")
    assert refused.json()["code"] == "role_linked_to_profile"


def test_the_access_follows_the_role(school, direction):
    user = UserFactory(school=school, role="CASHIER")
    direction.patch(f"{USERS}{user.pk}/", {"role": "PARENT"}, format="json")
    assert user.school_accesses.count() == 1
    direction.patch(f"{USERS}{user.pk}/", {"role": "CASHIER"}, format="json")
    assert user.school_accesses.count() == 0


def test_an_address_of_the_staff_or_another_family_is_refused(parent_user, invited, elsewhere):
    cashier = UserFactory(school=SchoolFactory(), role="CASHIER")
    assert (
        invite(elsewhere[1], elsewhere[2], cashier.email, phone="+237 600000001").status_code == 400
    )
    contact = {"last_name": "Autre", "phone": "+237 600112233", "email": parent_user.email}
    student = make_student(elsewhere[2])
    response = elsewhere[1].post(
        f"/api/students/{student.pk}/guardians/", {**contact, "create_account": True}, format="json"
    )
    assert response.status_code == 400
    assert parent_user.school_accesses.count() == 2
