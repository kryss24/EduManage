"""Tuteurs : réutilisation, liens, comptes parents et fiche partagée."""

from dataclasses import replace

import pytest

from apps.academics.models import Guardian, StudentGuardian
from apps.accounts.models import User
from apps.core.models import AuditLog
from apps.tenants import plans
from tests.factories import GuardianFactory, SchoolFactory, SuperAdminFactory, UserFactory

from .student_helpers import URL, create, guardian, make_classroom, make_student, patch

pytestmark = pytest.mark.django_db
GUARDIANS = "/api/guardians/"


@pytest.fixture
def school(db):
    return SchoolFactory(plan="STANDARD")


@pytest.fixture
def student(school):
    return make_student(make_classroom(school))


@pytest.fixture
def direction(auth_client, school):
    return auth_client(UserFactory(school=school))


def attach(client, student, **data):
    return client.post(f"{URL}{student.id}/guardians/", data, format="json")


@pytest.mark.parametrize(
    ("role", "status"),
    [("SCHOOL_ADMIN", 200), ("TEACHER", 403), ("PARENT", 403), ("CASHIER", 403)],
)
def test_family_contacts_are_for_the_direction(auth_client, school, role, status):
    target = GuardianFactory(school=school)
    client = auth_client(UserFactory(school=school, role=role))
    assert client.get(GUARDIANS).status_code == status
    assert client.get(f"{GUARDIANS}{target.id}/").status_code == status
    changed = client.patch(f"{GUARDIANS}{target.id}/", {"last_name": "N"}, format="json")
    assert changed.status_code == status


def test_SEC_01_guardians_of_other_schools(direction, other_school, student):
    foreign = GuardianFactory(school=other_school, last_name="Étranger")
    assert direction.get(f"{GUARDIANS}?search=étranger").json()["count"] == 0
    assert direction.get(f"{GUARDIANS}{foreign.id}/").status_code == 404
    assert attach(direction, student, guardian_id=str(foreign.id)).status_code == 404
    # Même téléphone, autre école : une nouvelle fiche, jamais celle d'en face.
    created = attach(direction, student, last_name="Ici", phone=foreign.phone)
    assert created.json()["guardian_id"] != str(foreign.id)


def test_same_phone_reuses_guardian_and_fills_blanks_only(direction, school, student):
    known = GuardianFactory(
        school=school, first_name="", last_name="Fotso", phone="+237 699 000 001"
    )
    item = guardian(
        first_name="Jean", last_name="Autre", phone="+237699000001", email="jean@fotso.test"
    )
    body = create(direction, make_classroom(school, "CP2"), guardians=[item]).json()
    assert body["guardians"][0]["guardian_id"] == str(known.id)
    known.refresh_from_db()
    assert (known.first_name, known.last_name) == ("Jean", "Fotso")
    assert known.email == "jean@fotso.test"


def test_patch_synchronises_guardians(direction, student):
    kept = student.student_guardians.get().guardian
    items = [guardian(phone=kept.phone, relationship="OTHER"), guardian()]
    body = patch(direction, student, guardians=items).json()
    assert [g["relationship"] for g in body["guardians"]] == ["OTHER", "TUTOR"]
    body = patch(direction, student, guardians=[guardian()]).json()
    assert [g["last_name"] for g in body["guardians"]] == ["Ndongo"]
    assert Guardian.objects.filter(pk=kept.pk).exists()  # la fiche reste, le lien part
    assert patch(direction, student, guardians=[]).status_code == 400
    metadata = AuditLog.objects.filter(action="update_student").first().metadata
    assert metadata["guardians"]["removed"] == [str(kept.id)]


def test_attach_and_detach(direction, school, student):
    sibling = GuardianFactory(school=school)
    created = attach(direction, student, guardian_id=str(sibling.id), relationship="FATHER")
    assert created.status_code == 201
    assert created.json()["relationship"] == "FATHER"
    again = attach(direction, student, guardian_id=str(sibling.id))
    assert (again.status_code, again.json()["code"]) == (409, "guardian_already_linked")
    missing = attach(direction, student, first_name="Seul")
    assert set(missing.json()) == {"last_name", "phone"}

    detail = f"{URL}{student.id}/guardians/"
    assert direction.delete(f"{detail}{sibling.id}/").status_code == 204
    assert direction.delete(f"{detail}{sibling.id}/").status_code == 404
    last = direction.delete(f"{detail}{student.student_guardians.get().guardian_id}/")
    assert (last.status_code, last.json()["code"]) == (409, "last_guardian_required")


def test_account_is_created_and_invited(
    direction, school, student, mailoutbox, django_capture_on_commit_callbacks
):
    item = guardian(email="claire@ndongo.test", create_account=True)
    with django_capture_on_commit_callbacks(execute=True):
        body = attach(direction, student, **item).json()
    assert body["warnings"] == []
    account = User.objects.get(email="claire@ndongo.test")
    assert (account.role, account.school) == ("PARENT", school)
    assert Guardian.objects.get(pk=body["guardian_id"]).user == account
    assert [message.to for message in mailoutbox] == [["claire@ndongo.test"]]
    shown = direction.get(f"{GUARDIANS}{body['guardian_id']}/").json()
    assert shown["has_account"] is True
    record = direction.get(f"{URL}{student.id}/").json()["guardians"]
    assert sorted(g["has_account"] for g in record) == [False, True]


def test_a_plan_without_parent_space_creates_guardian_without_account(
    auth_client, other_school, monkeypatch
):
    # Toutes les offres d'aujourd'hui ont l'espace parent.
    limits = replace(plans.PLAN_LIMITS["STARTER"], parent_space=False)
    monkeypatch.setitem(plans.PLAN_LIMITS, "STARTER", limits)
    client = auth_client(UserFactory(school=other_school))
    item = guardian(email="claire@ndongo.test", create_account=True)
    response = create(client, make_classroom(other_school), guardians=[item])
    assert response.status_code == 201
    assert "l'offre de l'école" in response.json()["warnings"][0]
    assert not User.objects.filter(role="PARENT").exists()
    assert client.get("/api/school-settings/").json()["parent_accounts_allowed"] is False


def test_account_refusals_cancel_everything(direction, school, student):
    SuperAdminFactory(email="plateforme@edumanage.test")
    classroom = make_classroom(school, "CP2")
    for email in ("", "PLATEFORME@edumanage.test"):
        item = guardian(email=email, create_account=True)
        response = create(direction, classroom, guardians=[item])
        assert response.status_code == 400
        assert list(response.json()) == ["guardians"]
    assert school.academics_student_set.count() == 1
    assert not Guardian.objects.filter(last_name="Ndongo").exists()


def test_existing_parent_account_is_linked(direction, school, student):
    account = UserFactory(school=school, role="PARENT", email="deja@la.test")
    target = student.student_guardians.get().guardian
    body = direction.patch(
        f"{GUARDIANS}{target.id}/", {"email": "Deja@la.test", "create_account": True}, format="json"
    ).json()
    assert body["has_account"] is True
    target.refresh_from_db()
    assert target.user == account


def test_update_guardian(direction, school, student):
    target = student.student_guardians.get().guardian
    other = GuardianFactory(school=school, phone="699000001")
    detail = f"{GUARDIANS}{target.id}/"
    body = direction.patch(detail, {"last_name": "Corrigé", "school": "x"}, format="json").json()
    assert (body["last_name"], body["school"]) == ("Corrigé", str(school.id))
    taken = direction.patch(detail, {"phone": "699 000 001"}, format="json")
    assert (taken.status_code, taken.json()["code"]) == (409, "guardian_phone_exists")
    assert direction.patch(detail, {"phone": "12"}, format="json").status_code == 400
    assert AuditLog.objects.get(action="update_guardian").metadata == {"fields": ["last_name"]}
    assert StudentGuardian.objects.filter(guardian=other).count() == 0
