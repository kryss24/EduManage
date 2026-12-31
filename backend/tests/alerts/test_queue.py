"""La file vidée par le worker : une absence arrive sur le téléphone."""

import datetime

import pytest
from django.utils import timezone
from rest_framework_simplejwt.tokens import AccessToken

from apps.alerts.models import PushDelivery, PushDevice
from apps.alerts.queue import MAX_ATTEMPTS, RETRY_AFTER, send_pending
from tests.attendance.attendance_helpers import absent, done
from tests.attendance.conftest import lessons, nine_o_clock  # noqa: F401
from tests.rls_testkit import restricted_role

from .alert_helpers import DEVICES, ENDPOINT, enabled

pytestmark = [pytest.mark.django_db, pytest.mark.usefixtures("lessons")]


@pytest.fixture(autouse=True)
def long_session(monkeypatch):
    monkeypatch.setattr(AccessToken, "lifetime", datetime.timedelta(days=3))


@pytest.fixture
def device(parent, browser, child):
    child.first_name, child.gender = "Marie-Claire", "F"
    child.save()
    return enabled(parent, browser)


@pytest.fixture
def finish_call(direction, classroom, child, django_capture_on_commit_callbacks):
    def finish(**when):
        with django_capture_on_commit_callbacks(execute=True):
            done(direction, classroom, absent(child), **when)

    return finish


def test_an_absence_reaches_the_phone(
    device, finish_call, school, browser, service, child, settings
):
    finish_call()
    assert service.calls == []  # l'enseignant n'attend pas
    settings.RLS_ENFORCED = True
    with restricted_role():
        assert send_pending() == 1
    message = browser.read(service.calls[0][1])
    assert message["title"] == school.name
    assert message["body"] == (
        "Marie-Claire est notée absente ce matin, lundi 7 septembre. "
        "Vous pouvez envoyer un motif à l'école."
    )
    assert message["url"].startswith(f"/parent/attendance?child={child.pk}")
    assert send_pending() == 0
    assert not PushDelivery.objects.exists()


def test_a_discreet_phone_names_nobody(parent, device, finish_call, school, browser, service):
    parent.patch(f"{DEVICES}{device['id']}/", {"discreet": True}, format="json")
    finish_call()
    send_pending()
    message = browser.read(service.calls[0][1])
    assert (message["title"], message["body"]) == ("EduManage", "Vous avez un message de l'école.")


def test_every_phone_of_the_parent(parent, device, finish_call, browser, service):
    enabled(parent, browser, f"{ENDPOINT}2")
    finish_call()
    assert send_pending() == 2


def test_a_past_day_does_not_ring(device, finish_call, nine_o_clock):  # noqa: F811
    nine_o_clock.shift(datetime.timedelta(days=1))
    finish_call()
    assert not PushDelivery.objects.exists()


def test_a_phone_that_left_is_forgotten(device, finish_call, service, settings):
    finish_call()
    service.answer = 410
    settings.RLS_ENFORCED = True
    with restricted_role():
        assert send_pending() == 0
    assert not PushDevice.objects.exists()


def test_a_broken_service_is_tried_three_times(device, finish_call, service, nine_o_clock):  # noqa: F811
    finish_call()
    service.answer = 503
    for attempt in range(1, MAX_ATTEMPTS + 2):
        send_pending()
        assert len(service.calls) == min(attempt, MAX_ATTEMPTS)
        send_pending()  # pas avant le délai
        nine_o_clock.shift(RETRY_AFTER + datetime.timedelta(seconds=1))
    assert not PushDelivery.objects.exists()


def test_an_old_alert_is_dropped(device, finish_call, service):
    finish_call()
    old = timezone.now() - datetime.timedelta(hours=7)
    PushDelivery.objects.update(created_at=old)
    assert send_pending() == 0
    assert (service.calls, PushDelivery.objects.count()) == ([], 0)


def test_a_disabled_account_receives_nothing(device, finish_call, service, parent_user):
    finish_call()
    parent_user.is_active = False
    parent_user.save()
    assert send_pending() == 0
    assert (service.calls, PushDelivery.objects.count()) == ([], 0)


def test_removing_a_phone_removes_its_waiting_alerts(parent, device, finish_call):
    finish_call()
    assert parent.delete(f"{DEVICES}{device['id']}/").status_code == 204
    assert not PushDelivery.objects.exists()


def test_without_a_key_nothing_waits(device, finish_call, settings):
    settings.PUSH_PRIVATE_KEY = ""
    finish_call()
    assert not PushDelivery.objects.exists()
    assert send_pending() == 0
