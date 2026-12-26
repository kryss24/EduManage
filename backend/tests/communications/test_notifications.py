"""Notifications : création, compteur, lecture, conservation."""

import datetime

import pytest
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.core.management.base import CommandError
from django.utils import timezone

from apps.communications.models import Notification
from apps.communications.notifications import notify_grades_published
from apps.grades.models import ClassroomSequence
from tests.factories import SchoolFactory, StudentGuardianFactory, UserFactory
from tests.finance.payment_helpers import cancel, make_config, make_parent, pay
from tests.grades.workflow_helpers import publish_all, submit, validate

from .helpers import NOTIFICATIONS, UNREAD

pytestmark = pytest.mark.django_db


@pytest.fixture
def commit(django_capture_on_commit_callbacks):
    return lambda: django_capture_on_commit_callbacks(execute=True)


def add(user, number=1, **fields):
    return Notification.objects.create(
        school=user.school,
        user=user,
        category="GENERAL",
        title="Mot",
        message="Bonjour",
        event=f"test:{number}",
        **fields,
    )


def unread(client):
    return client.get(UNREAD).json()["unread_count"]


def test_publication_notifies_each_parent_once(
    commit, direction, classroom, sequence, complete, parent, parent_user
):
    twin = complete[2]
    StudentGuardianFactory(student=twin, guardian=parent_user.guardian_profiles.get())
    other = make_parent(complete[1])
    left = make_parent(complete[1])
    left.is_active = False
    left.save()
    with commit():
        publish_all(direction, classroom, sequence)
    assert set(Notification.objects.values_list("user", flat=True)) == {parent_user.id, other.id}
    notify_grades_published(ClassroomSequence.objects.get())  # rejouée : rien de plus
    assert Notification.objects.count() == 2

    body = parent.get(NOTIFICATIONS).json()
    assert (body["count"], body["unread_count"]) == (1, 1)
    row = body["results"][0]
    assert (row["category"], row["is_read"], row["student_id"]) == ("GRADES", False, None)
    assert complete[0].first_name in row["message"] and twin.first_name in row["message"]
    assert row["link"].startswith("/parent/results?child=")
    single = Notification.objects.get(user=other)
    assert single.student_id == complete[1].id
    assert "15" not in single.message  # aucune note dans le texte


def test_submission_and_validation_notify_nobody(commit, direction, classroom, sequence, complete):
    make_parent(complete[0])
    with commit():
        submit(direction, classroom, sequence)
        validate(direction, classroom, sequence)
    assert not Notification.objects.exists()


def test_payment_notifies_the_parents_of_the_child(
    commit, direction, classroom, students, parent, parent_user
):
    second = make_parent(students[0])
    make_parent(students[1])
    installment = make_config(classroom)[0]
    key = "9d5cbb0e-8d5f-4e5c-9a43-5a4d8c0b7f11"
    for _ in range(2):  # une requête rejouée ne notifie pas deux fois
        with commit():
            assert pay(direction, students[0], installment, 12_345, key=key).status_code < 300
    assert set(Notification.objects.values_list("user", flat=True)) == {parent_user.id, second.id}
    row = parent.get(NOTIFICATIONS).json()["results"][0]
    assert (row["category"], row["student_id"]) == ("PAYMENT", str(students[0].id))
    assert "345" not in row["message"]  # le montant n'est pas dans le texte


def test_cancellation_notifies_the_parents_of_the_child(
    commit, direction, classroom, students, parent, parent_user
):
    make_parent(students[1])
    with commit():
        payment = pay(direction, students[0], make_config(classroom)[0], 12_345).json()
    for _ in range(2):  # la seconde annulation est refusée et ne notifie pas
        with commit():
            cancel(direction, payment["id"], reason="Chèque impayé")
    assert set(Notification.objects.values_list("user", flat=True)) == {parent_user.id}
    row = parent.get(NOTIFICATIONS).json()["results"][0]
    assert (row["title"], row["category"]) == ("Paiement annulé", "PAYMENT")
    assert row["link"] == f"/parent?child={students[0].id}"
    # Ni le montant, ni le motif saisi par la direction.
    assert "345" not in row["message"] and "impayé" not in row["message"]


def test_a_failure_does_not_cancel_the_payment(commit, direction, classroom, students, monkeypatch):
    def broken(payment):
        raise RuntimeError("panne")

    monkeypatch.setattr("apps.communications.receivers.notify_payment_recorded", broken)
    with commit():
        response = pay(direction, students[0], make_config(classroom)[0])
    assert response.status_code == 201


def test_no_notification_without_the_parent_space(
    commit, direction, classroom, sequence, complete, school
):
    make_parent(complete[0])
    school.plan = "STARTER"
    school.save()
    with commit():
        publish_all(direction, classroom, sequence)
    assert not Notification.objects.exists()


def test_reading(parent, parent_user, other_parent, students):
    first, second, third = (add(parent_user, number) for number in range(3))
    foreign = add(students[1].student_guardians.last().guardian.user)
    assert (unread(parent), unread(other_parent)) == (3, 1)

    assert parent.post(f"{NOTIFICATIONS}{first.id}/read/").json() == {"ok": True}
    first.refresh_from_db()
    read_at = first.read_at
    parent.post(f"{NOTIFICATIONS}{first.id}/read/")
    first.refresh_from_db()
    assert first.read_at == read_at
    assert unread(parent) == 2

    assert parent.post(f"{NOTIFICATIONS}{foreign.id}/read/").status_code == 404
    assert parent.post(f"{NOTIFICATIONS}read-all/").json() == {"ok": True}
    assert (unread(parent), unread(other_parent)) == (0, 1)
    assert all(row["is_read"] for row in parent.get(NOTIFICATIONS).json()["results"])


def test_list_is_paginated_and_light(parent, parent_user, django_assert_max_num_queries):
    for number in range(25):
        add(parent_user, number)
    body = parent.get(NOTIFICATIONS).json()
    assert (body["count"], len(body["results"]), body["unread_count"]) == (25, 20, 25)
    dates = [row["created_at"] for row in body["results"]]
    assert dates == sorted(dates, reverse=True)
    assert len(parent.get(NOTIFICATIONS, {"page_size": 1000}).json()["results"]) == 25
    with django_assert_max_num_queries(3):  # compte, école, compteur
        unread(parent)


def test_retention(parent_user):
    old, recent = add(parent_user, 1), add(parent_user, 2)
    for item, days in ((old, 181), (recent, 179)):
        date = timezone.now() - datetime.timedelta(days=days)
        Notification.objects.filter(pk=item.pk).update(created_at=date)
    call_command("delete_old_notifications")
    assert list(Notification.objects.all()) == [recent]
    call_command("delete_old_notifications", days=30)
    assert not Notification.objects.exists()
    with pytest.raises(CommandError):
        call_command("delete_old_notifications", days=0)


def test_model_refuses_another_school():
    user = UserFactory(school=SchoolFactory(), role="PARENT")
    with pytest.raises(ValidationError):
        Notification.objects.create(
            school=SchoolFactory(), user=user, category="GENERAL", title="a", message="b", event="c"
        )
    assert str(add(user)) == "Mot"
