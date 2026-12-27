"""API des écoles : gestion par la plateforme et par la direction."""

import pytest
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken

from apps.academics.models import Level
from apps.accounts.models import User
from apps.core.models import AuditLog
from apps.tenants.models import School
from tests.conftest import TRUSTED_ORIGIN
from tests.factories import SchoolFactory, SuperAdminFactory, UserFactory

pytestmark = pytest.mark.django_db
URL = "/api/schools/"
VALID = {"name": "École La Réussite", "city": "Bafoussam", "plan": "STANDARD"}


@pytest.fixture
def root(auth_client):
    return auth_client(SuperAdminFactory())


@pytest.mark.parametrize(
    ("role", "schools_status", "own_status"),
    [
        ("SCHOOL_ADMIN", 403, 200),
        ("TEACHER", 403, 403),
        ("PARENT", 403, 403),
        ("CASHIER", 403, 403),
    ],
)
def test_access_by_role(auth_client, school, role, schools_status, own_status):
    client = auth_client(UserFactory(school=school, role=role))
    detail = f"{URL}{school.id}/"
    assert client.get(URL).status_code == schools_status
    assert client.post(URL, VALID, format="json").status_code == schools_status
    assert client.get(detail).status_code == schools_status
    assert client.patch(detail, {"plan": "PREMIUM"}, format="json").status_code == schools_status
    assert client.post(f"{detail}deactivate/").status_code == schools_status
    assert client.get("/api/school/").status_code == own_status
    assert client.patch("/api/school/", {"city": "Buea"}, format="json").status_code == own_status


def test_anonymous_is_rejected(api_client, school):
    assert api_client.get(URL).status_code == 401
    assert api_client.get("/api/school/").status_code == 401


def test_list_filters_search_and_ordering(root):
    SchoolFactory(name="Alpha", city="Douala", plan="STARTER")
    SchoolFactory(name="Beta", city="Yaoundé", plan="PREMIUM", is_active=False)

    def names(query):
        return [s["name"] for s in root.get(f"{URL}?{query}").json()["results"]]

    assert names("ordering=-name") == ["Beta", "Alpha"]
    assert names("plan=PREMIUM") == ["Beta"]
    assert names("is_active=true") == ["Alpha"]
    assert names("search=yaound") == ["Beta"]
    assert root.get(f"{URL}?ordering=logo").status_code == 400
    assert root.get(f"{URL}?plan=GRATUIT").status_code == 400
    assert names("search=' OR 1=1 --") == []


def test_list_does_not_grow_queries(root, django_assert_max_num_queries):
    SchoolFactory.create_batch(15)
    with django_assert_max_num_queries(4):
        assert root.get(URL).json()["count"] == 15


def test_create_school_with_levels_and_first_admin(
    root, mailoutbox, django_capture_on_commit_callbacks
):
    admin = {"email": "Directrice@Reussite.test", "first_name": "Awa", "last_name": "Ndi"}
    with django_capture_on_commit_callbacks(execute=True):
        response = root.post(URL, {**VALID, "admin": admin}, format="json")

    assert response.status_code == 201, response.content
    body = response.json()
    assert set(body) == {
        "id", "name", "city", "plan", "currency", "timezone",
        "is_active", "created_at", "updated_at",
    }  # fmt: skip
    assert body["currency"] == "XAF"
    school = School.objects.get(pk=body["id"])
    assert Level.objects.filter(school=school).count() == 6
    user = User.objects.get(school=school)
    assert (user.email, user.role) == ("directrice@reussite.test", "SCHOOL_ADMIN")
    assert not user.has_usable_password()
    assert [m.to for m in mailoutbox] == [["directrice@reussite.test"]]
    assert AuditLog.objects.filter(action="create_school", school=school).exists()


def test_create_school_is_all_or_nothing(root, monkeypatch):
    def fail(*args, **kwargs):
        raise RuntimeError("panne")

    monkeypatch.setattr("apps.tenants.api.services.create_school_user", fail)
    admin = {"email": "a@b.test", "first_name": "A", "last_name": "B"}
    assert root.post(URL, {**VALID, "admin": admin}, format="json").status_code == 500
    assert not School.objects.filter(name=VALID["name"]).exists()
    assert not Level.objects.exists()


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("name", " "),
        ("name", "x" * 201),
        ("name", "ÉCOLE DÉJÀ LÀ"),
        ("city", ""),
        ("plan", "GRATUIT"),
        ("currency", "ABC"),
        ("timezone", "Mars/Olympus"),
        ("admin", {"email": "pas-un-email", "first_name": "A", "last_name": "B"}),
    ],
)
def test_create_school_validation(root, field, value):
    SchoolFactory(name="École déjà là")
    response = root.post(URL, {**VALID, field: value}, format="json")
    assert response.status_code == 400
    assert list(response.json()) == [field]


def test_school_cannot_be_deleted(root, school):
    assert root.delete(f"{URL}{school.id}/").status_code == 405


@pytest.mark.parametrize("via_patch", [True, False])
def test_deactivation_cuts_access_and_sessions(api_client, login_as, school, via_patch):
    from rest_framework.test import APIClient

    member = UserFactory(school=school)
    outsider = UserFactory()
    member_client, outsider_client, root = api_client, APIClient(), APIClient()
    access = login_as(member_client, member)
    login_as(outsider_client, outsider)
    root.credentials(HTTP_AUTHORIZATION=f"Bearer {login_as(root, SuperAdminFactory())}")

    detail = f"{URL}{school.id}/"
    if via_patch:
        response = root.patch(detail, {"is_active": False}, format="json")
    else:
        response = root.post(f"{detail}deactivate/")
    assert response.status_code == 200
    assert response.json()["is_active"] is False

    me = member_client.get("/api/auth/me/", HTTP_AUTHORIZATION=f"Bearer {access}")
    assert me.status_code == 403
    assert BlacklistedToken.objects.filter(token__user=member).count() == 1
    assert not BlacklistedToken.objects.filter(token__user=outsider).exists()

    # La réactivation ne rouvre pas les anciennes sessions.
    assert root.post(f"{detail}activate/").json()["is_active"] is True
    refreshed = member_client.post("/api/auth/refresh/", headers={"Origin": TRUSTED_ORIGIN})
    assert refreshed.status_code == 401


def test_update_audits_old_and_new_values(root, school):
    response = root.patch(f"{URL}{school.id}/", {"plan": "PREMIUM"}, format="json")
    assert response.json()["plan"] == "PREMIUM"
    entry = AuditLog.objects.get(action="update_school")
    assert entry.metadata["changes"] == {"plan": {"old": "STARTER", "new": "PREMIUM"}}

    root.patch(f"{URL}{school.id}/", {"plan": "PREMIUM"}, format="json")
    assert AuditLog.objects.filter(action="update_school").count() == 1


def test_direction_edits_its_school_but_not_plan_nor_state(auth_client, school, other_school):
    client = auth_client(UserFactory(school=school))
    response = client.patch(
        "/api/school/",
        {"city": "Kribi", "plan": "PREMIUM", "is_active": False, "id": str(other_school.id)},
        format="json",
    )
    assert response.status_code == 200
    school.refresh_from_db()
    other_school.refresh_from_db()
    assert (school.city, school.plan, school.is_active) == ("Kribi", "STARTER", True)
    assert other_school.city == "Douala"


def test_direction_rename_does_not_reveal_other_schools(auth_client, school, other_school):
    client = auth_client(UserFactory(school=school))
    response = client.patch("/api/school/", {"name": other_school.name}, format="json")
    assert response.status_code == 200


def test_the_first_admin_needs_a_new_address(root):
    """Un compte existant devrait d'abord accepter : l'école naîtrait sans direction."""
    known = UserFactory(role="TEACHER")
    admin = {"email": known.email.upper(), "first_name": "A", "last_name": "B"}
    refused = root.post(URL, {**VALID, "admin": admin}, format="json")
    assert (refused.status_code, list(refused.json())) == (400, ["admin"])
    assert not School.objects.filter(name=VALID["name"]).exists()


@pytest.mark.parametrize("url", ["/api/school/", "/api/users/", "/api/academics/context/"])
def test_super_admin_must_name_a_school(root, school, url):
    assert root.get(url).status_code == 400
    assert root.get(url, headers={"X-School-Id": str(school.id)}).status_code == 200
