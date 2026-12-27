"""Une personne, un compte, plusieurs postes : un seul ouvert, et ses droits seulement."""

import pytest

from apps.accounts.models import SchoolAccess, User
from apps.accounts.school_access import can_sign_in
from tests.academics.student_helpers import make_classroom, make_student
from tests.academics.teacher_school_helpers import hire, teach
from tests.conftest import login
from tests.factories import SuperAdminFactory, UserFactory
from tests.grades.grade_helpers import make_sequence

from .post_helpers import ME, POST_REQUESTS, SPACES, at, give, propose
from .schools_helpers import add_child_elsewhere, client_of, invite, second_school

pytestmark = [pytest.mark.django_db, pytest.mark.usefixtures("enforced")]

CLASSROOMS = "/api/academics/classrooms/"
PAYMENTS = "/api/payments/"
USERS = "/api/users/"
CHILDREN = "/api/parent/children/"


@pytest.fixture
def elsewhere():
    return second_school(name="Les Lauriers")


@pytest.fixture
def user(school, elsewhere):
    """Dirige et enseigne dans la première école, tient la caisse de la seconde."""
    user = UserFactory(school=school, role="SCHOOL_ADMIN", first_name="Esther")
    teach(user, make_classroom(school, "CP1"))
    give(user, elsewhere[0], "CASHIER")
    add_child_elsewhere(user, elsewhere[2], first_name="Aline")
    return user


def test_each_post_gives_its_own_rights_only(user, school, elsewhere):
    client = client_of(user)
    allowed = {
        "SCHOOL_ADMIN": (school, {CLASSROOMS: 200, PAYMENTS: 200, USERS: 200, CHILDREN: 403}),
        "TEACHER": (school, {CLASSROOMS: 200, PAYMENTS: 403, USERS: 403, CHILDREN: 403}),
        "CASHIER": (elsewhere[0], {CLASSROOMS: 403, PAYMENTS: 200, USERS: 403, CHILDREN: 403}),
        "PARENT": (None, {CLASSROOMS: 403, USERS: 403, CHILDREN: 200}),
    }
    for role, (place, pages) in allowed.items():
        for page, status in pages.items():
            assert client.get(page, headers=at(role, place)).status_code == status, (role, page)


def test_a_post_never_opens_a_school_where_the_role_was_not_given(user, school, elsewhere):
    client = client_of(user)
    for role, foreign in (("SCHOOL_ADMIN", elsewhere[0]), ("CASHIER", school)):
        assert client.get(PAYMENTS, headers=at(role, foreign)).status_code == 404
    stranger = second_school(name="Inconnue")[0]
    assert client.get(PAYMENTS, headers=at("CASHIER", stranger)).status_code == 404


def test_the_session_describes_the_open_post(user, school, elsewhere, api_client):
    first = login(api_client, user.email).json()
    assert (first["user"]["role"], first["school"]["name"]) == ("SCHOOL_ADMIN", school.name)
    assert first["spaces"] == ["SCHOOL_ADMIN", "TEACHER", "CASHIER", "PARENT"]
    posts = [(post["role"], post["school"]["name"]) for post in first["posts"]]
    assert posts == [
        ("SCHOOL_ADMIN", school.name),
        ("TEACHER", school.name),
        ("CASHIER", "Les Lauriers"),
    ]
    assert set(first["posts"][0]["school"]) == {"id", "name", "currency", "timezone"}
    give(user, elsewhere[0], "TEACHER")
    body = client_of(user).get(ME, headers=at("TEACHER", elsewhere[0])).json()
    assert (body["user"]["role"], body["school"]["name"]) == ("TEACHER", "Les Lauriers")
    assert body["permissions"]["tuition_payments"] == "-"


def test_the_choice_page_sums_up_each_post(user, school, elsewhere):
    classroom = school.academics_classroom_set.get()
    make_sequence(classroom.academic_year)
    for _ in range(2):
        make_student(classroom)
    body = client_of(user).get(SPACES, headers=at("x", elsewhere[0])).json()
    rows = [(p["role"], p["classrooms"], p["grades_to_enter"]) for p in body["posts"]]
    assert rows == [("SCHOOL_ADMIN", [], 0), ("TEACHER", ["CP1"], 2), ("CASHIER", [], 0)]
    assert [child["first_name"] for child in body["parent"]["children"]] == ["Aline"]


def test_a_single_post_account_and_the_platform(school):
    cashier = client_of(UserFactory(school=school, role="CASHIER"))
    body = cashier.get(SPACES).json()
    assert (body["parent"], len(body["posts"]), body["requests"]) == (None, 1, [])
    root = client_of(SuperAdminFactory())
    assert root.get(SPACES).status_code == 403
    assert root.get(ME).json()["posts"] == []


def test_a_post_is_proposed_accepted_then_opened(user, school, elsewhere):
    """Déjà caissier ailleurs : la nouvelle demande se voit quand même."""
    sent = propose(client_of(UserFactory(school=school)), user.email)
    assert sent.status_code == 201, sent.json()
    client = client_of(user)
    assert client.get(ME).json()["pending_spaces"] == ["CASHIER"]
    assert client.get(PAYMENTS, headers=at("CASHIER", school)).status_code == 404
    (request,) = client.get(SPACES).json()["requests"]
    assert (request["role"], request["school_name"]) == ("CASHIER", school.name)
    path = f"{POST_REQUESTS}{request['id']}/accept/"
    assert client_of(UserFactory(school=school)).post(path).status_code == 404
    # Répond depuis n'importe quel poste, une seule fois.
    assert client.post(path, headers=at("PARENT")).json() == {"ok": True}
    assert client.post(path).status_code == 404
    assert client.get(PAYMENTS, headers=at("CASHIER", school)).status_code == 200


def test_a_refused_post_leaves_nothing(user, school):
    direction = client_of(UserFactory(school=school))
    propose(direction, user.email)
    request = SchoolAccess.objects.get(status="PENDING")
    client = client_of(user)
    # Chaque demande ne se traite que sur sa propre route.
    assert client.post(f"/api/teacher/school-requests/{request.pk}/accept/").status_code == 404
    assert client.post(f"{POST_REQUESTS}{request.pk}/refuse/").json() == {"ok": True}
    assert not SchoolAccess.objects.filter(pk=request.pk).exists()
    assert direction.get(f"{USERS}{user.pk}/").json()["roles"] == ["SCHOOL_ADMIN", "TEACHER"]


def test_a_withdrawn_proposal_can_no_longer_be_answered(school, elsewhere):
    guest = UserFactory(school=elsewhere[0], role="TEACHER")
    direction = client_of(UserFactory(school=school))
    propose(direction, guest.email)
    assert direction.post(f"{USERS}{guest.pk}/deactivate/").json()["is_active"] is False
    client = client_of(guest)
    assert client.get(SPACES).json()["requests"] == []
    request = SchoolAccess.objects.get(status="PENDING")
    assert client.post(f"{POST_REQUESTS}{request.pk}/accept/").status_code == 404


def test_the_director_who_teaches_and_the_cashier_who_is_a_parent(school, elsewhere):
    """Enseignant et parent passent par leur fiche, avec l'adresse d'un compte connu."""
    director = UserFactory(school=school)
    client = client_of(director)
    assert hire(client, director.email).status_code == 201
    assert client.get(ME).json()["pending_spaces"] == ["TEACHER"]
    cashier = UserFactory(school=school, role="CASHIER")
    assert invite(elsewhere[1], elsewhere[2], cashier.email).status_code == 201
    assert client_of(cashier).get(ME).json()["pending_spaces"] == ["PARENT"]
    refused = hire(client, SuperAdminFactory().email)
    assert (refused.status_code, list(refused.json())) == (400, ["email"])


def test_without_its_original_role_the_account_opens_another(user, school):
    SchoolAccess.objects.filter(user=user, role="SCHOOL_ADMIN").update(is_active=False)
    client = client_of(user)
    assert client.get(ME).json()["user"]["role"] == "TEACHER"
    assert client.get(PAYMENTS, headers=at("SCHOOL_ADMIN", school)).status_code == 403
    assert User.objects.get(pk=user.pk).role == "SCHOOL_ADMIN"
    SchoolAccess.objects.filter(user=user).update(is_active=False)
    assert not can_sign_in(User.objects.get(pk=user.pk))


def test_a_closed_school_only_closes_its_own_posts(user, school):
    client = client_of(user)
    school.is_active = False
    school.save()
    body = client.get(ME).json()
    assert body["spaces"] == ["CASHIER", "PARENT"]
    assert client.get(PAYMENTS, headers=at("CASHIER")).status_code == 200


def test_each_post_signs_its_own_notices(user, school):
    """Le même auteur : la direction signe pour l'école, l'enseignant de son nom."""
    classroom = school.academics_classroom_set.get()
    client = client_of(user)
    data = {"message": "Sortie vendredi", "classroom": str(classroom.pk)}
    url = "/api/school-notices/"
    for role in ("TEACHER", "SCHOOL_ADMIN"):
        sent = client.post(url, data, format="json", headers=at(role, school))
        assert sent.status_code == 201, sent.json()
    rows = client.get(url, headers=at("SCHOOL_ADMIN", school)).json()["results"]
    signed = {(row["status"], row["author_name"]) for row in rows}
    assert signed == {("PUBLISHED", None), ("PENDING", user.get_full_name())}
    (own,) = client.get(url, headers=at("TEACHER", school)).json()["results"]
    assert own["status"] == "PENDING"
