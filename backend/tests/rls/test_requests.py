"""Contexte d'école posé et retiré à chaque requête HTTP."""

import pytest
from django.db import connection
from django.http import StreamingHttpResponse
from django.urls import path
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import AccessToken

from apps.academics.models import Level
from apps.accounts.models import User
from apps.communications.models import Notification
from apps.core.models import AuditLog
from apps.core.rls import AdminReason, admin_context, current_context, school_context
from tests.factories import DEFAULT_TEST_PASSWORD, LevelFactory, UserFactory
from tests.finance.payment_helpers import make_parent, make_paying_class, pay
from tests.rls_testkit import restricted_role

pytestmark = pytest.mark.usefixtures("enforced")


class CarelessView(APIView):
    """Oublie volontairement tout filtre d'école."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(sorted(Level.objects.values_list("name", flat=True)))

    def post(self, request):
        school = User.objects.get(pk=request.user.pk).school
        Level.objects.create(
            school=school, name=request.data["then"], order=900 + len(request.data["then"])
        )
        if request.data["then"] == "crash":
            raise RuntimeError("panne")
        if request.data["then"] == "sql":
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1 / 0")
        raise ValidationError("refus")


class CarelessStream(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        names = Level.objects.order_by("name").values_list("name", flat=True)
        return StreamingHttpResponse(f"{name};" for name in names.iterator())


urlpatterns = [
    path("api/careless/", CarelessView.as_view()),
    path("api/stream/", CarelessStream.as_view()),
]

careless = pytest.mark.urls("tests.rls.test_requests")


def client_of(api_client, user):
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {AccessToken.for_user(user)}")
    return api_client


@pytest.fixture
def levels(school, other_school):
    return LevelFactory(school=school, name="Chez nous"), LevelFactory(
        school=other_school, name="Chez eux"
    )


@careless
@pytest.mark.django_db
def test_SEC_01_a_forgotten_filter_leaks_nothing(api_client, school, levels):
    client = client_of(api_client, UserFactory(school=school))
    assert client.get("/api/careless/").json() == ["Chez nous"]


@careless
@pytest.mark.django_db
def test_a_super_admin_sees_nothing_before_choosing_a_school(api_client, school, levels):
    client = client_of(api_client, UserFactory(role="SUPER_ADMIN", school=None))
    # L'en-tête n'a d'effet qu'une fois vérifié par `get_request_school`.
    response = client.get("/api/careless/", headers={"X-School-Id": str(school.pk)})
    assert response.json() == []


@careless
@pytest.mark.django_db(transaction=True)
def test_the_context_never_reaches_the_next_request(api_client, school, other_school, levels):
    ours, theirs = UserFactory(school=school), UserFactory(school=other_school)
    api_client.raise_request_exception = False
    for then, status in (("refuse", 400), ("crash", 500), ("sql", 500)):
        client = client_of(api_client, ours)
        assert client.post("/api/careless/", {"then": then}).status_code == status
        assert current_context() == ("", False)  # même connexion, déjà vide
        assert client_of(api_client, theirs).get("/api/careless/").json() == ["Chez eux"]
    # Une panne annule tout ; un simple refus garde ce qui précède, comme avant.
    written = Level.objects.filter(name__in=["refuse", "crash", "sql"]).values_list(
        "name", flat=True
    )
    assert list(written) == ["refuse"]


@careless
@pytest.mark.django_db(transaction=True)
def test_a_streamed_file_keeps_the_school(api_client, school, levels):
    response = client_of(api_client, UserFactory(school=school)).get("/api/stream/")
    # Le contenu est lu après la requête : le rôle restreint est remis à la main.
    with restricted_role():
        assert response.getvalue() == b"Chez nous;"
    assert current_context() == ("", False)


@pytest.mark.django_db
def test_an_invalid_token_opens_nothing(api_client, levels):
    api_client.credentials(HTTP_AUTHORIZATION="Bearer faux")
    assert api_client.get("/api/academics/levels/").status_code == 401


@pytest.mark.django_db
@pytest.mark.parametrize("role", ["SCHOOL_ADMIN", "SUPER_ADMIN"])
def test_login_refresh_password_and_logout(api_client, login_as, school, role):
    user = UserFactory(role=role, school=None if role == "SUPER_ADMIN" else school)
    origin = {"Origin": "http://localhost:3000"}
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_as(api_client, user)}")
    assert api_client.get("/api/auth/me/").json()["user"]["email"] == user.email
    assert api_client.post("/api/auth/refresh/", headers=origin).status_code == 200
    new = "Un-autre-mot-de-passe-2026"
    body = {"old_password": DEFAULT_TEST_PASSWORD, "new_password": new}
    response = api_client.post("/api/auth/change-password/", body)
    assert response.status_code == 204, response.content
    login_as(api_client, user, new)
    assert api_client.post("/api/auth/logout/", headers=origin).status_code == 204
    actions = set(AuditLog.objects.filter(user=user).values_list("action", flat=True))
    assert actions == {"login_success", "password_changed", "logout"}


@pytest.mark.django_db
def test_an_address_used_in_another_school_is_refused(api_client, school, other_school):
    taken = UserFactory(school=other_school)
    client = client_of(api_client, UserFactory(school=school))
    data = {"email": taken.email, "first_name": "A", "last_name": "B", "role": "TEACHER"}
    response = client.post("/api/users/", data)
    assert response.status_code == 400
    assert response.json() == {"email": ["Cette adresse e-mail est déjà utilisée."]}


@pytest.mark.django_db(transaction=True)
def test_subscribers_run_after_the_transaction_in_their_school(api_client, school):
    """La notification est créée hors de la transaction de la requête."""
    school.plan = "STANDARD"  # l'offre Starter n'a pas d'espace parent
    school.save()
    installments, students = make_paying_class(school)
    parent = make_parent(students[0])
    client = client_of(api_client, UserFactory(school=school))
    assert pay(client, students[0], installments[0], 10_000).status_code == 201
    assert Notification.objects.get().user == parent


@pytest.mark.django_db
def test_contexts_nest_and_are_restored(school, other_school):
    with school_context(school.pk):
        with admin_context(AdminReason.MAINTENANCE):
            assert current_context() == ("", True)
            with school_context(other_school.pk):
                assert current_context() == (str(other_school.pk), False)
        assert current_context() == (str(school.pk), False)


@pytest.mark.django_db
def test_admin_contexts_are_logged_with_their_reason(security_caplog):
    with admin_context(AdminReason.MAINTENANCE), admin_context(AdminReason.AUTHENTICATION):
        pass
    reasons = [r.reason for r in security_caplog.records if r.message == "rls_admin_context"]
    assert reasons == ["maintenance"]
