"""Accords des parents, et effet d'un refus sur la photo d'un seul enfant."""

import pytest

from apps.academics.models import StudentPhoto
from apps.consents.models import PhotoConsent, TermsAcceptance
from tests.academics.student_helpers import make_classroom, make_student
from tests.academics.test_api_student_photos import image_bytes, upload
from tests.communications.schools_helpers import client_of
from tests.factories import (
    GuardianFactory,
    SchoolFactory,
    StudentGuardianFactory,
    UserFactory,
)
from tests.finance.payment_helpers import make_parent

pytestmark = pytest.mark.django_db
URL = "/api/parent/consents/"


@pytest.fixture
def school(db):
    return SchoolFactory(plan="STANDARD")


@pytest.fixture
def children(school):
    """Une fratrie : le même compte pour les deux."""
    classroom = make_classroom(school)
    first = make_student(classroom, first_name="Aline")
    second = make_student(classroom, first_name="Bruno")
    record = make_parent(first).guardian_profiles.get()
    StudentGuardianFactory(student=second, guardian=record)
    return first, second


@pytest.fixture
def parent(children):
    account = children[1].student_guardians.get(guardian__user__isnull=False).guardian.user
    return client_of(account)


@pytest.fixture
def direction(school):
    return client_of(UserFactory(school=school))


def answer(client, **choices):
    return client.patch(URL, {"photo_consents": choices}, format="json")


def send_photo(direction, student):
    return upload(direction, student, image_bytes(size=(60, 60)))


def refused(direction, student):
    return direction.get(f"/api/students/{student.pk}/").json()["photo_refused"]


def test_terms_are_accepted_once_per_account(parent):
    before = parent.get(URL).json()
    assert before["terms_version"] == "1" and before["accepted_version"] is None
    assert [c["first_name"] for c in before["children"]] == ["Aline", "Bruno"]
    for _ in range(2):
        after = parent.patch(URL, {"accepted_version": "1"}, format="json").json()
    assert after["accepted_version"] == "1" and after["accepted_at"]
    assert TermsAcceptance.objects.count() == 1


def test_an_old_version_is_refused(parent):
    response = parent.patch(URL, {"accepted_version": "0"}, format="json")
    assert response.status_code == 409 and response.json()["code"] == "terms_outdated"


def test_a_refusal_only_touches_that_child(parent, direction, children):
    first, second = children
    for child in children:
        assert send_photo(direction, child).status_code == 200
    body = answer(parent, **{str(first.pk): "REFUSED"}).json()
    assert [c["photo_consent"] for c in body["children"]] == ["REFUSED", None]
    assert list(StudentPhoto.objects.values_list("student", flat=True)) == [second.pk]
    assert refused(direction, first) and not refused(direction, second)
    response = send_photo(direction, first)
    assert response.status_code == 409 and response.json()["code"] == "photo_refused"
    assert send_photo(direction, second).status_code == 200


def test_changing_ones_mind_keeps_the_history(parent, direction, children):
    child = children[0]
    for choice in ("REFUSED", "REFUSED", "ALLOWED"):
        assert answer(parent, **{str(child.pk): choice}).status_code == 200
    history = PhotoConsent.objects.order_by("created_at").values_list("choice", flat=True)
    assert list(history) == ["REFUSED", "ALLOWED"]
    assert not refused(direction, child)
    assert send_photo(direction, child).status_code == 200


def test_one_parent_who_refuses_is_enough_until_detached(parent, direction, children, school):
    child = children[0]
    account = UserFactory(school=school, role="PARENT")
    record = GuardianFactory(school=school, user=account)
    bond = StudentGuardianFactory(student=child, guardian=record)
    other = client_of(account)
    answer(parent, **{str(child.pk): "ALLOWED"})
    answer(other, **{str(child.pk): "REFUSED"})
    assert refused(direction, child)
    # L'autre parent ne l'apprend pas.
    assert parent.get(f"/api/students/{child.pk}/").json()["photo_refused"] is False
    assert parent.get(URL).json()["children"][0]["photo_consent"] == "ALLOWED"
    bond.delete()
    assert not refused(direction, child)


def test_only_ones_own_children(parent, school):
    stranger = make_student(make_classroom(school, "CE1"))
    response = answer(parent, **{str(stranger.pk): "REFUSED"})
    assert response.status_code == 400 and not PhotoConsent.objects.exists()


@pytest.mark.parametrize("choices", [{"abc": "REFUSED"}, {"ID": "PEUT-ETRE"}])
def test_unreadable_answers(parent, children, choices):
    choices = {key.replace("ID", str(children[0].pk)): value for key, value in choices.items()}
    assert answer(parent, **choices).status_code == 400


def test_closed_to_other_roles(direction, api_client):
    assert direction.get(URL).status_code == 403
    assert api_client.get(URL).status_code == 401
