"""Un parent relié à plusieurs écoles les voit réunies, chaque objet disant la sienne."""

import pytest

from apps.accounts.models import SchoolAccess, User
from apps.communications.models import Notification, SupportRequest
from apps.communications.notifications import _create
from apps.core.models import AuditLog
from tests.academics.student_helpers import make_student
from tests.factories import SchoolFactory
from tests.finance.payment_helpers import URL as PAYMENTS
from tests.finance.payment_helpers import make_config, make_parent, pay

from .helpers import CHILDREN, MESSAGES, NOTICES, NOTIFICATIONS, PROFILE, ask, of_child, write
from .schools_helpers import SCHOOLS, add_child_elsewhere, client_of, second_school

pytestmark = [pytest.mark.django_db, pytest.mark.usefixtures("enforced")]


@pytest.fixture
def elsewhere(school):
    """Seconde école, sa direction et sa classe."""
    return second_school(name="Horizon")


@pytest.fixture
def sibling(parent_user, elsewhere):
    return add_child_elsewhere(parent_user, elsewhere[2], first_name="Zoé")


@pytest.fixture
def family(parent_user, sibling):
    """Client du parent, relié aux deux écoles."""
    return client_of(parent_user)


def notify(user, school, event="essai"):
    _create(school, event, [{"user_id": user.pk, "title": event, "message": "x"}])


def test_children_of_every_school(family, child, sibling, school):
    rows = family.get(CHILDREN).json()["results"]
    assert {(row["student_id"], row["school"], row["school_name"]) for row in rows} == {
        (str(child.id), str(school.id), school.name),
        (str(sibling.id), str(sibling.school_id), "Horizon"),
    }
    for student in (child, sibling):
        for page in ("overview", "results", "tuition"):
            body = of_child(family, student, page).json()
            assert body["child"]["school"] == str(student.school_id)


def test_each_child_follows_the_settings_of_its_school(family, sibling, elsewhere):
    make_config(elsewhere[2])
    assert of_child(family, sibling, "tuition").json()["total_due"] == 150_000


def test_the_other_children_of_both_schools_stay_hidden(family, students, elsewhere):
    stranger = make_student(elsewhere[2])
    for student in (students[1], stranger):
        assert of_child(family, student, "overview").status_code == 404


def test_list_queries_do_not_grow_with_schools(family, parent_user, django_assert_max_num_queries):
    third = second_school()
    add_child_elsewhere(parent_user, third[2])
    with django_assert_max_num_queries(7):
        assert len(family.get(CHILDREN).json()["results"]) == 3


def test_notifications(family, parent_user, school, sibling):
    for number in range(2):
        notify(parent_user, sibling.school, f"n{number}")
    notify(parent_user, school)
    counts = {str(school.pk): 1, str(sibling.school_id): 2}
    body = family.get(NOTIFICATIONS).json()
    assert {row["school_name"] for row in body["results"]} == {school.name, "Horizon"}
    assert (body["unread_count"], body["unread_by_school"]) == (3, counts)

    filtered = family.get(NOTIFICATIONS, {"school": sibling.school_id}).json()
    assert {row["school"] for row in filtered["results"]} == {str(sibling.school_id)}
    assert (filtered["count"], filtered["unread_count"]) == (2, 3)
    assert family.get(NOTIFICATIONS, {"school": "x"}).status_code == 400

    only = {"school": str(sibling.school_id)}
    assert family.post(f"{NOTIFICATIONS}read-all/", only, format="json").json() == {"ok": True}
    assert family.get(NOTIFICATIONS).json()["unread_by_school"][str(school.pk)] == 1
    family.post(f"{NOTIFICATIONS}read-all/")
    assert family.get(NOTIFICATIONS).json()["unread_count"] == 0


def test_notifications_of_a_foreign_school_are_never_shown(family):
    foreign = SchoolFactory(plan="STANDARD")
    notify(make_parent(make_student(second_school()[2])), foreign)
    assert family.get(NOTIFICATIONS, {"school": foreign.pk}).json()["results"] == []


def test_support_requests(family, child, sibling, school, elsewhere):
    refused = ask(family)
    assert refused.status_code == 400
    assert list(refused.json()) == ["school"]
    assert ask(family, school=str(SchoolFactory().pk)).status_code == 400

    chosen = ask(family, school=str(sibling.school_id)).json()
    deduced = ask(family, student=str(child.id)).json()
    assert (chosen["school_name"], deduced["school"]) == ("Horizon", str(school.pk))
    assert {row["school"] for row in family.get(MESSAGES).json()["results"]} == {
        str(school.pk),
        str(sibling.school_id),
    }
    # Chaque direction ne lit que ses demandes, et sa réponse arrive au parent.
    (seen,) = elsewhere[1].get("/api/support-requests/").json()["results"]
    assert seen["id"] == chosen["id"]
    reply = elsewhere[1].post(
        f"/api/support-requests/{seen['id']}/messages/", {"body": "À 15 h."}, format="json"
    )
    assert reply.status_code == 200
    assert Notification.objects.get(event__startswith="support:").school_id == sibling.school_id
    thread = family.post(f"{MESSAGES}{chosen['id']}/messages/", {"body": "Merci."}, format="json")
    assert len(thread.json()["messages"]) == 3
    assert SupportRequest.objects.count() == 2


def test_shared_routes_follow_the_header(parent_user, child, sibling, school, elsewhere):
    write(elsewhere[1], message="Réunion à Horizon.")
    installment = make_config(elsewhere[2])[0]
    payment = pay(elsewhere[1], sibling, installment).json()

    default, there = client_of(parent_user), client_of(parent_user, sibling.school)
    assert default.get("/api/school-settings/").json()["name"] == school.name
    assert there.get("/api/school-settings/").json()["name"] == "Horizon"
    assert default.get(NOTICES).json()["results"] == []
    assert len(there.get(NOTICES).json()["results"]) == 1
    receipt = f"{PAYMENTS}{payment['id']}/receipt.pdf"
    assert (default.get(receipt).status_code, there.get(receipt).status_code) == (404, 200)
    for page in ("school-settings/", "school-notices/", "payments/"):
        for unknown in (SchoolFactory(), SchoolFactory.build()):
            assert client_of(parent_user, unknown).get(f"/api/{page}").status_code == 404


def test_the_header_gives_staff_no_other_school(direction, school, elsewhere):
    response = direction.get("/api/school-settings/", headers={"X-School-Id": str(elsewhere[0].pk)})
    assert response.json()["name"] == school.name


def test_a_school_only_cuts_its_own_access(family, parent_user, sibling, child, elsewhere, school):
    url = f"/api/users/{parent_user.pk}/"
    assert elsewhere[1].post(f"{url}deactivate/").json()["is_active"] is False
    assert [row["student_id"] for row in family.get(CHILDREN).json()["results"]] == [str(child.id)]
    assert client_of(parent_user, sibling.school).get(NOTICES).status_code == 404
    parent_user.refresh_from_db()
    assert parent_user.is_active

    assert elsewhere[1].post(f"{url}activate/").json()["is_active"] is True
    assert len(family.get(CHILDREN).json()["results"]) == 2


def test_the_first_school_can_leave_too(parent_user, family, direction, sibling, elsewhere):
    """L'école qui a créé le compte n'a pas plus de pouvoir que les autres."""
    url = f"/api/users/{parent_user.pk}/deactivate/"
    assert direction.post(url).json()["is_active"] is False
    assert [row["school_name"] for row in family.get(CHILDREN).json()["results"]] == ["Horizon"]
    signed_in = client_of(parent_user)
    assert signed_in.get("/api/auth/me/").json()["school"]["name"] == "Horizon"
    assert signed_in.patch(PROFILE, {"first_name": "Ève"}, format="json").status_code == 200
    parent_user.refresh_from_db()
    assert parent_user.first_name == "Ève"
    log = AuditLog.objects.get(action="update_own_profile")
    assert log.school_id == sibling.school_id

    elsewhere[1].post(url)
    assert User.objects.get(pk=parent_user.pk).is_active is False
    assert family.get(CHILDREN).status_code == 401


def test_a_closed_school_disappears_alone(family, sibling, child):
    sibling.school.is_active = False
    sibling.school.save()
    assert [row["student_id"] for row in family.get(CHILDREN).json()["results"]] == [str(child.id)]
    assert [row["name"] for row in family.get(SCHOOLS).json()["results"]] == [child.school.name]


def test_a_school_without_parent_space_is_left_out(family, sibling, child):
    sibling.school.plan = "STARTER"
    sibling.school.save()
    assert [row["student_id"] for row in family.get(CHILDREN).json()["results"]] == [str(child.id)]
    child.school.plan = "STARTER"
    child.school.save()
    assert family.get(CHILDREN).json()["code"] == "plan_feature_unavailable"


def test_an_account_has_one_access_per_school(parent_user, school):
    access = SchoolAccess.objects.get(user=parent_user)
    assert (access.school_id, access.status, access.is_active) == (school.pk, "ACCEPTED", True)
