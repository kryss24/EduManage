"""Rôles donnés par une école : les proposer, les couper un à un, les rouvrir."""

import pytest
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import SchoolAccess, User
from apps.core.models import AuditLog
from tests.communications.post_helpers import USERS, at, give, propose, set_role
from tests.communications.schools_helpers import client_of
from tests.factories import SchoolFactory, SuperAdminFactory, UserFactory

pytestmark = [pytest.mark.django_db, pytest.mark.usefixtures("enforced")]

PAYMENTS = "/api/payments/"


@pytest.fixture
def school(db):
    return SchoolFactory(plan="STANDARD")


@pytest.fixture
def direction(school):
    return client_of(UserFactory(school=school))


@pytest.fixture
def root(school):
    return client_of(SuperAdminFactory(), school)


@pytest.fixture
def person(school):
    """Dirige, enseigne et tient la caisse de la même école."""
    user = UserFactory(school=school, role="SCHOOL_ADMIN")
    give(user, school, "CASHIER", "TEACHER")
    return user


def line(client, user) -> dict:
    return client.get(f"{USERS}{user.pk}/").json()


def test_an_existing_account_answers_like_a_new_one(
    direction, school, other_school, mailoutbox, django_capture_on_commit_callbacks
):
    known = UserFactory(school=other_school, role="TEACHER", first_name="Vrai", phone="677000001")
    with django_capture_on_commit_callbacks(execute=True):
        old = propose(direction, known.email.upper(), phone="677000002")
    with django_capture_on_commit_callbacks(execute=True):
        new = propose(direction, "neuf@ecole.test", phone="677000002")
    assert (old.status_code, new.status_code) == (201, 201)
    old, new = old.json(), new.json()
    assert old["first_name"] == "Marc" and old["roles"] == ["CASHIER"]
    for body in (old, new):
        for key in ("id", "email", "date_joined"):
            body.pop(key)
    assert old == new
    traces = AuditLog.objects.filter(action="create_user").values_list("metadata", flat=True)
    assert list(traces) == [{"role": "CASHIER"}] * 2
    # Le compte n'est pas modifié, et son titulaire est prévenu.
    account = User.objects.get(pk=known.pk)
    assert (account.first_name, account.phone, account.role) == ("Vrai", "677000001", "TEACHER")
    assert mailoutbox[0].to == [known.email]
    assert "confier sa caisse" in mailoutbox[0].body


def test_refused_proposals(direction, root, school, person, other_school):
    known = UserFactory(school=other_school, role="CASHIER")
    assert propose(direction, known.email).status_code == 201
    refused = [
        propose(direction, known.email),  # déjà proposé
        propose(direction, person.email),  # déjà donné
        propose(direction, SuperAdminFactory().email),
        propose(direction, known.email, "TEACHER"),  # passe par sa fiche
    ]
    for response in refused:
        assert (response.status_code, list(response.json())) == (400, ["email"])
    assert propose(direction, known.email, "SCHOOL_ADMIN").status_code == 403
    assert propose(root, known.email, "SCHOOL_ADMIN").status_code == 201


def test_a_school_sees_only_the_roles_it_gave(direction, person, other_school):
    give(person, other_school, "PARENT")
    row = line(direction, person)
    assert (row["role"], row["roles"]) == ("SCHOOL_ADMIN", ["SCHOOL_ADMIN", "TEACHER", "CASHIER"])
    assert row["closed_roles"] == []
    there = line(client_of(UserFactory(school=other_school)), person)
    assert (there["role"], there["roles"]) == ("PARENT", ["PARENT"])
    for role, count in (("CASHIER", 1), ("PARENT", 0)):
        assert direction.get(USERS, {"role": role}).json()["count"] == count


def test_closing_one_role_keeps_the_others(direction, school, person):
    client = client_of(person)
    RefreshToken.for_user(person)
    closed = set_role(direction, person, "CASHIER", "deactivate")
    assert closed.status_code == 200, closed.json()
    body = closed.json()
    assert (body["closed_roles"], body["is_active"]) == (["CASHIER"], True)
    assert body["roles"] == ["SCHOOL_ADMIN", "TEACHER", "CASHIER"]
    assert client.get(PAYMENTS, headers=at("CASHIER", school)).status_code == 403
    assert client.get(PAYMENTS, headers=at("SCHOOL_ADMIN", school)).status_code == 200
    assert not BlacklistedToken.objects.filter(token__user=person).exists()
    metadata = AuditLog.objects.get(action="update_user").metadata
    assert metadata["given_role"] == "CASHIER"
    # Rouvert sans nouvel accord.
    assert set_role(direction, person, "CASHIER", "activate").json()["closed_roles"] == []
    assert client.get(PAYMENTS, headers=at("CASHIER", school)).status_code == 200


def test_closing_a_role_never_touches_another_school(direction, person, other_school):
    give(person, other_school, "CASHIER")
    set_role(direction, person, "CASHIER", "deactivate")
    client = client_of(person)
    assert client.get(PAYMENTS, headers=at("CASHIER", other_school)).status_code == 200


def test_reopening_one_role_of_a_closed_account(root, direction, person):
    assert root.post(f"{USERS}{person.pk}/deactivate/").status_code == 200
    body = line(direction, person)
    assert (body["is_active"], len(body["closed_roles"])) == (False, 3)
    assert User.objects.get(pk=person.pk).is_active is False
    body = set_role(direction, person, "TEACHER", "activate").json()
    assert (body["is_active"], body["closed_roles"]) == (True, ["SCHOOL_ADMIN", "CASHIER"])
    assert client_of(person).get("/api/auth/me/").json()["spaces"] == ["TEACHER"]


def test_who_may_close_which_role(direction, root, person, other_school):
    give(person, other_school, "PARENT")
    # Donné ailleurs, inconnu, ou compte d'une autre école : la même réponse.
    stranger = UserFactory(school=other_school, role="CASHIER")
    for user, role in ((person, "PARENT"), (person, "PIRATE"), (stranger, "CASHIER")):
        assert set_role(direction, user, role, "deactivate").status_code == 404
    refused = set_role(direction, person, "SCHOOL_ADMIN", "deactivate")
    assert (refused.status_code, refused.json()["code"]) == (403, "role_not_allowed")
    # L'administrateur garde la main sur ses propres autres rôles, pas sur sa direction.
    own = client_of(person)
    assert set_role(own, person, "SCHOOL_ADMIN", "deactivate").status_code == 403
    assert set_role(own, person, "TEACHER", "deactivate").status_code == 200
    # Tout le compte d'un autre administrateur reste réservé au super administrateur.
    for action in ("deactivate", "activate", "reset-password"):
        assert direction.post(f"{USERS}{person.pk}/{action}/").status_code == 403
    assert set_role(root, person, "SCHOOL_ADMIN", "deactivate").status_code == 200


def test_an_admin_elsewhere_is_an_ordinary_cashier_here(direction, person, other_school):
    there = client_of(UserFactory(school=other_school))
    give(person, other_school, "CASHIER")
    assert (
        there.patch(f"{USERS}{person.pk}/", {"first_name": "X"}, format="json").json()["first_name"]
        == "X"
    )
    assert there.post(f"{USERS}{person.pk}/deactivate/").status_code == 200
    assert line(direction, person)["closed_roles"] == []
    assert line(direction, person)["first_name"] != "X"


def test_the_last_admin_is_counted_by_access(root, school, other_school):
    admin = UserFactory(school=school)
    # Une proposition sans réponse et la direction d'une autre école ne comptent pas.
    guest = UserFactory(school=other_school)
    assert propose(root, guest.email, "SCHOOL_ADMIN").status_code == 201
    for path in ("deactivate/", "roles/SCHOOL_ADMIN/deactivate/"):
        refused = root.post(f"{USERS}{admin.pk}/{path}")
        assert (refused.status_code, refused.json()["code"]) == (409, "last_school_admin")
    SchoolAccess.objects.filter(user=guest, school=school).update(status="ACCEPTED")
    assert set_role(root, admin, "SCHOOL_ADMIN", "deactivate").status_code == 200
    # L'administrateur venu d'ailleurs est maintenant le dernier.
    refused = set_role(root, guest, "SCHOOL_ADMIN", "deactivate")
    assert refused.json()["code"] == "last_school_admin"


def test_the_role_of_a_shared_account_cannot_change(root, person):
    path = f"{USERS}{person.pk}/"
    refused = root.patch(path, {"role": "PARENT"}, format="json")
    assert (refused.status_code, refused.json()["code"]) == (409, "role_linked_to_profile")
    # Un rôle déjà donné n'est pas un changement.
    assert root.patch(path, {"role": "CASHIER"}, format="json").status_code == 200


def test_other_roles_may_not_use_these_routes(school, person):
    for role in ("TEACHER", "PARENT", "CASHIER"):
        client = client_of(UserFactory(school=school, role=role))
        assert set_role(client, person, "CASHIER", "deactivate").status_code == 403
