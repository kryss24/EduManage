"""API des comptes d'une école : droits, isolation et garde-fous."""

import pytest
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import User
from apps.core.models import AuditLog
from tests.factories import SchoolFactory, SuperAdminFactory, TeacherFactory, UserFactory

pytestmark = pytest.mark.django_db
URL = "/api/users/"


def payload(role="CASHIER", **extra):
    return {
        "email": "nouveau@ecole.test",
        "first_name": "Marc",
        "last_name": "Ondoa",
        "phone": "+237 677112233",
        "role": role,
        **extra,
    }


@pytest.fixture
def school(db):
    return SchoolFactory(plan="STANDARD")


@pytest.fixture
def admin(school):
    return UserFactory(school=school)


@pytest.fixture
def client(auth_client, admin):
    return auth_client(admin)


@pytest.fixture
def root(auth_client, school):
    """Super administrateur placé sur `school`."""
    client = auth_client(SuperAdminFactory())
    client.credentials(**client._credentials, HTTP_X_SCHOOL_ID=str(school.id))
    return client


@pytest.mark.parametrize("role", ["TEACHER", "PARENT", "CASHIER"])
def test_other_roles_have_no_access(auth_client, school, admin, role):
    client = auth_client(UserFactory(school=school, role=role))
    assert client.get(URL).status_code == 403
    assert client.post(URL, payload(), format="json").status_code == 403
    assert client.get(f"{URL}{admin.id}/").status_code == 403
    assert client.patch(f"{URL}{admin.id}/", {}, format="json").status_code == 403
    for action in ("activate", "deactivate", "reset-password"):
        assert client.post(f"{URL}{admin.id}/{action}/").status_code == 403


def test_anonymous_is_rejected(api_client):
    assert api_client.get(URL).status_code == 401


def test_list_is_scoped_filtered_and_ordered(client, school):
    UserFactory(school=school, role="TEACHER", last_name="Abena", is_active=False)
    UserFactory(school=school, role="CASHIER", last_name="Zang")
    UserFactory(last_name="Autre école")
    SuperAdminFactory()

    def names(query=""):
        return [u["last_name"] for u in client.get(f"{URL}?{query}").json()["results"]]

    assert len(names()) == 3
    assert names("role=TEACHER") == ["Abena"]
    assert names("is_active=false") == ["Abena"]
    assert names("search=zan") == ["Zang"]
    assert names("ordering=-last_name")[0] == "Zang"
    assert client.get(f"{URL}?ordering=password").status_code == 400
    assert client.get(f"{URL}?role=SUPER_ADMIN").status_code == 400


def test_list_does_not_grow_queries(client, school, django_assert_max_num_queries):
    UserFactory.create_batch(15, school=school)
    with django_assert_max_num_queries(5):
        assert client.get(URL).json()["count"] == 16


def test_SEC_01_other_school_user_is_not_found(client):
    stranger = UserFactory(role="TEACHER")
    detail = f"{URL}{stranger.id}/"
    assert client.get(detail).status_code == 404
    assert client.patch(detail, {"first_name": "X"}, format="json").status_code == 404
    for action in ("activate", "deactivate", "reset-password"):
        assert client.post(f"{detail}{action}/").status_code == 404
    header = {"X-School-Id": str(stranger.school_id)}
    assert client.get(detail, headers=header).status_code == 404


def test_create_invites_without_exposing_a_password(
    client, school, mailoutbox, django_capture_on_commit_callbacks
):
    with django_capture_on_commit_callbacks(execute=True):
        response = client.post(URL, payload(email="Nouveau@Ecole.test"), format="json")
    assert response.status_code == 201
    body = response.json()
    assert set(body) == {
        "id", "email", "first_name", "last_name", "phone", "role", "roles",
        "closed_roles", "school", "is_active", "date_joined", "invitation_sent",
    }  # fmt: skip
    assert body["invitation_sent"] is True
    user = User.objects.get(pk=body["id"])
    assert (user.email, user.school, user.is_active) == ("nouveau@ecole.test", school, True)
    assert not user.has_usable_password()
    assert len(mailoutbox) == 1
    assert AuditLog.objects.get(action="create_user").metadata == {"role": "CASHIER"}


def test_mass_assignment_is_ignored(client, school, other_school):
    response = client.post(
        URL,
        payload(
            school=str(other_school.id),
            is_staff=True,
            is_superuser=True,
            is_active=False,
            password="Un-Mot-De-Passe-2026!",
        ),
        format="json",
    )
    user = User.objects.get(pk=response.json()["id"])
    assert user.school == school
    assert (user.is_staff, user.is_superuser, user.is_active) == (False, False, True)
    assert not user.has_usable_password()


@pytest.mark.parametrize(
    ("role", "admin_status", "root_status"),
    [
        ("TEACHER", 201, 201),
        ("PARENT", 201, 201),
        ("CASHIER", 201, 201),
        ("SCHOOL_ADMIN", 403, 201),
        ("SUPER_ADMIN", 403, 403),
        ("PIRATE", 400, 400),
    ],
)
class TestCreatableRoles:
    def test_by_school_admin(self, client, role, admin_status, root_status):
        assert client.post(URL, payload(role), format="json").status_code == admin_status

    def test_by_super_admin(self, root, role, admin_status, root_status):
        assert root.post(URL, payload(role), format="json").status_code == root_status


@pytest.mark.parametrize(
    ("field", "value"),
    [("email", "pas-un-email"), ("email", "DEJA@pris.test"), ("phone", "abc"), ("last_name", "")],
)
def test_create_validation(client, field, value):
    SuperAdminFactory(email="deja@pris.test")
    response = client.post(URL, payload(**{field: value}), format="json")
    assert response.status_code == 400
    assert list(response.json()) == [field]


def test_parent_needs_the_parent_space(auth_client):
    starter = SchoolFactory(plan="STARTER")
    client = auth_client(UserFactory(school=starter))
    response = client.post(URL, payload("PARENT"), format="json")
    assert response.status_code == 403
    assert response.json()["code"] == "plan_feature_unavailable"

    # Le changement de rôle ne contourne pas l'offre.
    cashier = UserFactory(school=starter, role="CASHIER")
    response = client.patch(f"{URL}{cashier.id}/", {"role": "PARENT"}, format="json")
    assert response.json()["code"] == "plan_feature_unavailable"


def test_update_and_role_change_are_audited(client, school):
    user = UserFactory(school=school, role="CASHIER")
    response = client.patch(
        f"{URL}{user.id}/",
        {"first_name": "Nadège", "role": "TEACHER", "email": "pirate@x.test"},
        format="json",
    )
    assert response.status_code == 200
    assert response.json()["role"] == "TEACHER"
    assert response.json()["email"] == user.email
    metadata = AuditLog.objects.get(action="update_user").metadata
    assert metadata == {
        "fields": ["first_name", "role"],
        "role": {"old": "CASHIER", "new": "TEACHER"},
    }


def test_school_admin_cannot_touch_or_promote_an_admin(client, school):
    colleague = UserFactory(school=school)
    detail = f"{URL}{colleague.id}/"
    assert client.patch(detail, {"first_name": "X"}, format="json").status_code == 403
    assert client.post(f"{detail}deactivate/").status_code == 403
    assert client.post(f"{detail}reset-password/").status_code == 403
    cashier = UserFactory(school=school, role="CASHIER")
    for role in ("SCHOOL_ADMIN", "SUPER_ADMIN"):
        response = client.patch(f"{URL}{cashier.id}/", {"role": role}, format="json")
        assert response.status_code == 403
        assert response.json()["code"] == "role_not_allowed"


def test_self_protection(client, admin):
    detail = f"{URL}{admin.id}/"
    assert client.patch(detail, {"first_name": "Moi"}, format="json").status_code == 200
    for response in (
        client.post(f"{detail}deactivate/"),
        client.patch(detail, {"is_active": False}, format="json"),
    ):
        assert response.status_code == 409
        assert response.json()["code"] == "cannot_deactivate_self"
    response = client.patch(detail, {"role": "CASHIER"}, format="json")
    assert response.status_code == 409
    assert response.json()["code"] == "cannot_change_own_role"


def test_last_active_admin_is_kept(root, school, admin):
    UserFactory(school=school, is_active=False)
    UserFactory()  # administrateur d'une autre école : ne compte pas
    detail = f"{URL}{admin.id}/"
    for response in (
        root.post(f"{detail}deactivate/"),
        root.patch(detail, {"role": "TEACHER"}, format="json"),
    ):
        assert response.status_code == 409
        assert response.json()["code"] == "last_school_admin"

    UserFactory(school=school)
    assert root.post(f"{detail}deactivate/").status_code == 200


def test_role_linked_to_a_profile_cannot_change(client, school):
    user = UserFactory(school=school, role="TEACHER")
    TeacherFactory(school=school, user=user)
    response = client.patch(f"{URL}{user.id}/", {"role": "CASHIER"}, format="json")
    assert response.status_code == 409
    assert response.json()["code"] == "role_linked_to_profile"


def test_deactivation_revokes_sessions_and_can_be_undone(client, school):
    user = UserFactory(school=school, role="CASHIER")
    RefreshToken.for_user(user)
    RefreshToken.for_user(user)
    assert client.post(f"{URL}{user.id}/deactivate/").json()["is_active"] is False
    assert BlacklistedToken.objects.filter(token__user=user).count() == 2
    assert AuditLog.objects.get(action="update_user").metadata["is_active"] == {
        "old": True,
        "new": False,
    }
    response = client.post(f"{URL}{user.id}/reset-password/")
    assert (response.status_code, response.json()["code"]) == (409, "account_inactive")
    assert client.post(f"{URL}{user.id}/activate/").json()["is_active"] is True


def test_user_cannot_be_deleted(client, admin):
    assert client.delete(f"{URL}{admin.id}/").status_code == 405
