"""Invitation et mot de passe oublié : liens, non-énumération, sessions."""

import re
from datetime import timedelta

import pytest
import time_machine
from django.contrib.auth.tokens import default_token_generator
from django.utils import timezone
from rest_framework.throttling import SimpleRateThrottle

from apps.accounts.api.links import (
    invitation_tokens,
    make_link_token,
    password_reset_tokens,
    queue_access_link,
)
from apps.accounts.models import SchoolAccess
from apps.core.models import AuditLog
from apps.core.notifications import Message, SmsChannel
from tests.accounts.test_throttling import _enable_throttles
from tests.conftest import TRUSTED_ORIGIN, login
from tests.factories import SchoolFactory, UserFactory

pytestmark = pytest.mark.django_db
REQUEST = "/api/auth/password-reset/"
CONFIRM = "/api/auth/password-reset/confirm/"
ACCEPT = "/api/auth/invitation/accept/"
PASSWORD = "Nouveau-Secret-2026!"


@pytest.fixture
def invited(db):
    user = UserFactory(school=SchoolFactory(name="L'École & Co"), first_name="Awa")
    user.set_unusable_password()
    user.save()
    return user


def token_in(email):
    return re.search(r"token=([\w-]+)", email.body).group(1)


def choose(client, url, token, password=PASSWORD, confirm=None):
    return client.post(
        url,
        {"token": token, "new_password": password, "confirm_password": confirm or password},
        format="json",
    )


@pytest.mark.parametrize("url", [ACCEPT, CONFIRM])
def test_invitation_email_leads_to_a_login(api_client, invited, mailoutbox, url):
    queue_access_link(invited)
    [email] = mailoutbox
    assert email.to == [invited.email]
    assert "L'École & Co" in email.body
    assert "72 heures" in email.body
    link = f"https://app.example.test/reset-password?token={token_in(email)}"
    assert link in email.body
    assert link in email.alternatives[0].content
    assert "École &amp; Co" in email.alternatives[0].content

    assert login(api_client, invited.email, PASSWORD).status_code == 401
    assert choose(api_client, url, token_in(email)).status_code == 200
    assert login(api_client, invited.email, PASSWORD).status_code == 200
    assert AuditLog.objects.filter(action="invitation_accepted", user=invited).exists()


def test_reset_email_single_use_and_closes_sessions(api_client, mailoutbox):
    user = UserFactory()
    login(api_client, user.email)
    response = api_client.post(REQUEST, {"email": user.email.upper()}, format="json")
    assert response.status_code == 200
    [email] = mailoutbox
    assert "1 heure " in email.body

    token = token_in(email)
    assert choose(api_client, CONFIRM, token).status_code == 200
    refreshed = api_client.post("/api/auth/refresh/", headers={"Origin": TRUSTED_ORIGIN})
    assert refreshed.status_code == 401
    assert login(api_client, user.email, PASSWORD).status_code == 200

    reused = choose(api_client, CONFIRM, token, "Encore-Un-Autre-2026!")
    assert reused.status_code == 400
    assert reused.json() == {
        "detail": "Ce lien de réinitialisation est invalide ou a expiré.",
        "code": "invalid_or_expired_token",
    }
    assert AuditLog.objects.filter(action="password_reset_requested", user=user).exists()
    assert AuditLog.objects.filter(action="password_reset_completed", user=user).exists()


def test_every_older_link_dies_with_the_new_password(api_client):
    user = UserFactory()
    first = make_link_token(user, password_reset_tokens)
    with time_machine.travel(timezone.now() + timedelta(minutes=5)):
        second = make_link_token(user, password_reset_tokens)
        assert choose(api_client, CONFIRM, second).status_code == 200
        assert choose(api_client, CONFIRM, first).status_code == 400


@pytest.mark.parametrize(
    ("generator", "url", "hours"),
    [(invitation_tokens, ACCEPT, 72), (password_reset_tokens, CONFIRM, 1)],
)
def test_links_expire(api_client, generator, url, hours):
    user = UserFactory()
    token = make_link_token(user, generator)
    now = timezone.now()
    with time_machine.travel(now + timedelta(hours=hours, seconds=5)):
        assert choose(api_client, url, token).status_code == 400
    with time_machine.travel(now + timedelta(hours=hours, seconds=-60)):
        assert choose(api_client, url, token).status_code == 200


def test_forged_tokens_are_rejected(api_client):
    user, other = UserFactory(), UserFactory()
    token = make_link_token(user, password_reset_tokens)
    for forged in (
        "n'importe quoi",
        token[:-1] + ("0" if token[-1] != "0" else "1"),
        token.replace(user.pk.hex, other.pk.hex),
        f"{user.pk.hex}-{default_token_generator.make_token(user)}",
        f"{user.pk.hex}-",
        user.pk.hex,
    ):
        response = choose(api_client, CONFIRM, forged)
        assert response.status_code == 400
        assert response.json()["code"] == "invalid_or_expired_token"
    # Un lien de réinitialisation n'est pas une invitation.
    assert choose(api_client, ACCEPT, token).status_code == 400


@pytest.mark.parametrize("disabled", ["user", "school"])
def test_disabled_account_cannot_use_a_link(api_client, mailoutbox, disabled):
    user = UserFactory()
    token = make_link_token(user, password_reset_tokens)
    target = user if disabled == "user" else user.school
    target.is_active = False
    target.save()
    assert choose(api_client, CONFIRM, token).status_code == 400
    assert api_client.post(REQUEST, {"email": user.email}, format="json").status_code == 200
    assert mailoutbox == []


@pytest.mark.parametrize("weak", ["court", "123456789012345", "motdepasse", "password1234"])
def test_password_rules_apply_and_keep_the_link_usable(api_client, weak):
    token = make_link_token(UserFactory(), password_reset_tokens)
    response = choose(api_client, CONFIRM, token, weak)
    assert response.status_code == 400
    assert list(response.json()) == ["new_password"]
    mismatch = choose(api_client, CONFIRM, token, confirm="Autre-Secret-2026!")
    assert list(mismatch.json()) == ["confirm_password"]
    assert choose(api_client, CONFIRM, token).status_code == 200


def test_reset_unlocks_an_account_locked_by_failures(api_client):
    user = UserFactory()
    for _ in range(5):
        login(api_client, user.email, "faux")
    assert login(api_client, user.email).status_code == 429
    choose(api_client, CONFIRM, make_link_token(user, password_reset_tokens))
    assert login(api_client, user.email, PASSWORD).status_code == 200


def test_no_account_enumeration(api_client, monkeypatch, django_assert_num_queries):
    """Corps, code et travail fait pendant la requête identiques : la
    recherche du compte est reportée hors requête, donc aucune requête SQL."""
    jobs = []
    monkeypatch.setattr(
        "apps.accounts.api.views.run_in_background", lambda func, *args: jobs.append(args[0])
    )
    known, inactive = UserFactory(), UserFactory(is_active=False)
    emails = [known.email, inactive.email, "inconnu@nulle-part.test"]
    responses = []
    for email in emails:
        with django_assert_num_queries(0):
            responses.append(api_client.post(REQUEST, {"email": email}, format="json"))
    assert {r.status_code for r in responses} == {200}
    assert len({r.content for r in responses}) == 1
    assert jobs == emails
    assert api_client.post(REQUEST, {"email": "invalide"}, format="json").status_code == 400


def test_no_token_nor_address_in_logs(api_client, mailoutbox, security_caplog, monkeypatch):
    user = UserFactory()
    api_client.post(REQUEST, {"email": user.email}, format="json")
    token = token_in(mailoutbox[0])

    def broken_smtp(self, *args, **kwargs):
        raise OSError(f"refus pour {user.email} : {token}")

    monkeypatch.setattr("django.core.mail.EmailMultiAlternatives.send", broken_smtp)
    assert api_client.post(REQUEST, {"email": user.email}, format="json").status_code == 200
    assert "background_task_failed" in security_caplog.text
    everything = security_caplog.text + str([r.__dict__ for r in security_caplog.records])
    assert token not in everything
    assert user.email not in everything
    assert token not in str(list(AuditLog.objects.values_list("metadata", flat=True)))


def test_throttling_by_ip_and_by_address(api_client, monkeypatch):
    rates = {"password_reset": "3/min", "password_reset_email": "100/hour"}
    monkeypatch.setattr(SimpleRateThrottle, "THROTTLE_RATES", rates)
    _enable_throttles(monkeypatch, **rates)

    def ask(email, ip):
        return api_client.post(REQUEST, {"email": email}, format="json", REMOTE_ADDR=ip).status_code

    assert [ask(f"ip{i}@x.test", "10.0.0.1") for i in range(4)] == [200, 200, 200, 429]
    rates["password_reset_email"] = "2/hour"
    assert [ask("cible@x.test", f"10.0.1.{i}") for i in range(3)] == [200, 200, 429]
    assert ask("CIBLE@x.test", "10.0.1.9") == 429


def test_admin_sends_the_right_kind_of_link(
    auth_client, invited, mailoutbox, django_capture_on_commit_callbacks
):
    client = auth_client(UserFactory(school=invited.school))
    teacher = UserFactory(school=invited.school, role="TEACHER")
    SchoolAccess.objects.filter(user=invited).update(role="CASHIER")
    with django_capture_on_commit_callbacks(execute=True):
        for user in (invited, teacher):
            assert client.post(f"/api/users/{user.id}/reset-password/").status_code == 200
    assert [m.subject.split()[0] for m in mailoutbox] == ["Votre", "Réinitialisation"]
    assert AuditLog.objects.filter(action="send_access_link").count() == 2


def test_sms_channel_is_not_available(invited):
    with pytest.raises(NotImplementedError):
        SmsChannel().send(invited, Message("", "", {}))
