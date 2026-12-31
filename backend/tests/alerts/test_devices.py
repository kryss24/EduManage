"""Activer, régler, essayer et retirer les alertes d'un téléphone."""

import hashlib

import pytest

from apps.alerts.models import PushDevice

from .alert_helpers import ALERTS, DEVICES, ENDPOINT, enable, enabled

pytestmark = pytest.mark.django_db


def test_a_parent_enables_a_phone(parent, browser):
    device = enabled(parent, browser)
    assert device["name"] == "Téléphone Android"
    assert device["fingerprint"] == hashlib.sha256(ENDPOINT.encode()).hexdigest()
    assert device["discreet"] is False
    body = parent.get(ALERTS).json()
    assert body["devices"] == [device]
    assert len(body["public_key"]) == 87
    assert ENDPOINT not in str(body)  # qui connaît l'adresse peut écrire au téléphone


def test_enabling_again_keeps_one_line_and_the_choice(parent, browser):
    device = enabled(parent, browser)
    changed = parent.patch(f"{DEVICES}{device['id']}/", {"discreet": True}, format="json")
    assert changed.json()["discreet"] is True
    assert enabled(parent, browser) == changed.json()
    assert PushDevice.objects.count() == 1


def test_a_shared_phone_only_alerts_the_last_account(parent, other_parent, browser):
    enabled(parent, browser)
    enabled(other_parent, browser)
    assert parent.get(ALERTS).json()["devices"] == []
    assert len(other_parent.get(ALERTS).json()["devices"]) == 1


def test_the_oldest_phone_leaves_after_five(parent, browser):
    ids = [enabled(parent, browser, f"{ENDPOINT}{n}")["id"] for n in range(6)]
    kept = [row["id"] for row in parent.get(ALERTS).json()["devices"]]
    assert kept == ids[:0:-1]


@pytest.mark.parametrize(
    "endpoint",
    [
        "https://example.com/push",
        "http://fcm.googleapis.com/x",
        "https://fcm.googleapis.com.evil.com/x",
        "https://evil.com/fcm.googleapis.com",
        "https://fcm.googleapis.com@evil.com/x",
        "https://evilpush.apple.com.evil.com/x",
        "https://fcm.googleapis.com:8443/x",
        "https://127.0.0.1/x",
        "https://[::1/x",
        "file:///etc/passwd",
    ],
)
def test_the_server_only_writes_to_known_services(endpoint, parent, browser):
    response = enable(parent, browser, endpoint)
    assert response.status_code == 400
    assert not PushDevice.objects.exists()


@pytest.mark.parametrize(
    "endpoint",
    [
        "https://updates.push.services.mozilla.com/wpush/v2/x",
        "https://web.push.apple.com/x",
        "https://db5p.notify.windows.com/w/?token=x",
    ],
)
def test_the_other_browsers(endpoint, parent, browser):
    enabled(parent, browser, endpoint)


@pytest.mark.parametrize("fields", [{"p256dh": "AAAA"}, {"p256dh": "é"}, {"auth": "AAAA"}])
def test_wrong_keys(fields, parent, browser):
    assert enable(parent, browser, **fields).status_code == 400


def test_a_phone_is_only_seen_by_its_owner(parent, other_parent, direction, browser):
    url = f"{DEVICES}{enabled(parent, browser)['id']}/"
    assert other_parent.delete(url).status_code == 404
    assert other_parent.patch(url, {"discreet": True}, format="json").status_code == 404
    assert other_parent.post(f"{url}test/").status_code == 404
    assert direction.get(ALERTS).status_code == 403
    assert parent.delete(url).status_code == 204
    assert not PushDevice.objects.exists()


def test_the_test_message_is_encrypted_for_this_phone(parent, browser, service):
    device = enabled(parent, browser)
    assert parent.post(f"{DEVICES}{device['id']}/test/").json() == {"ok": True}
    ((url, body, headers),) = service.calls
    assert url == ENDPOINT
    assert b"Essai" not in body
    assert browser.read(body)["body"] == "Essai : les alertes fonctionnent sur ce téléphone."
    sent = {name.lower(): value for name, value in headers.items()}
    assert (sent["urgency"], sent["content-encoding"]) == ("high", "aes128gcm")
    assert sent["authorization"].startswith("vapid ")


@pytest.mark.parametrize(
    ("answer", "code"), [(410, "device_gone"), (500, "push_failed"), (0, "push_failed")]
)
def test_a_failed_test_says_so(answer, code, parent, browser, service):
    device = enabled(parent, browser)
    service.answer = answer
    response = parent.post(f"{DEVICES}{device['id']}/test/")
    assert (response.status_code, response.json()["code"]) == (409, code)


def test_without_a_key_alerts_are_not_offered(parent, browser, settings):
    settings.PUSH_PRIVATE_KEY = ""
    assert parent.get(ALERTS).json() == {"public_key": None, "devices": []}
    response = enable(parent, browser)
    assert (response.status_code, response.json()["code"]) == (409, "alerts_unavailable")
