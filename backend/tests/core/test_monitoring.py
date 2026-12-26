"""Rien de personnel ne part vers Sentry, et rien ne part sans `SENTRY_DSN`."""

import logging

import environ
import pytest
import sentry_sdk
from django.core.handlers.wsgi import WSGIHandler
from django.core.signals import request_finished, request_started
from django.db import close_old_connections
from django.test import RequestFactory
from sentry_sdk.transport import Transport

from config.monitoring import clean_event, init_sentry, sentry_options
from tests.conftest import login
from tests.core.test_production_settings import _run
from tests.factories import UserFactory

SECRETS = {
    "email": "awa.ngono@parents.example",
    "phone": "+237 699 12 34 56",
    "phone_plain": "677123456",
    "name": "Ngono",
    "password": "Mot-de-passe-secret-42",
    "cookie": "valeur-du-cookie",
    "token": "eyJhbGciOiJIUzI1NiJ9.eyJ1c2VyX2lkIjoiMSJ9.signature",
}


def fake_env(monkeypatch, **values):
    for name in ("SENTRY_DSN", "RELEASE", "SENTRY_ENVIRONMENT", "SENTRY_TRACES_SAMPLE_RATE"):
        monkeypatch.delenv(name, raising=False)
    for name, value in values.items():
        monkeypatch.setenv(name, value)
    return environ.Env()


@pytest.fixture
def sent(monkeypatch):
    """Les événements tels qu'ils quitteraient le serveur."""
    events = []

    class Recorder(Transport):
        def capture_envelope(self, envelope):
            events.extend(item.payload.json for item in envelope.items if item.payload.json)

    env = fake_env(
        monkeypatch,
        SENTRY_DSN="https://public@sentry.example.test/1",
        RELEASE="v1.2.3",
        SENTRY_TRACES_SAMPLE_RATE="1.0",
    )
    sentry_sdk.init(**sentry_options(env), transport=Recorder)
    yield events
    sentry_sdk.get_client().close()
    sentry_sdk.get_global_scope().set_client(None)


@pytest.fixture
def kept_connection():
    """Django ferme la connexion entre deux requêtes ; ici, elle porte le test."""
    for signal in (request_started, request_finished):
        signal.disconnect(close_old_connections)
    yield
    for signal in (request_started, request_finished):
        signal.connect(close_old_connections)


def assert_clean(events):
    text = repr(events)
    for label, secret in SECRETS.items():
        assert secret not in text, label


@pytest.mark.django_db
def test_no_personal_data_leaves_the_server(sent, kept_connection, monkeypatch):
    def explode(*args, **kwargs):
        nom = SECRETS["name"]  # visible dans la pile d'appels
        logging.getLogger("security").error("Échec pour %s", SECRETS["email"])
        raise ValueError(f"{nom} : {SECRETS['email']}, {SECRETS['phone']}")

    monkeypatch.setattr("apps.accounts.views._authenticate", explode)
    request = RequestFactory().post(
        f"/api/auth/login/?search={SECRETS['name']}&tel={SECRETS['phone_plain']}",
        {"email": SECRETS["email"], "password": SECRETS["password"]},
        content_type="application/json",
        headers={
            "Authorization": f"Bearer {SECRETS['token']}",
            "Cookie": f"edumanage_refresh={SECRETS['cookie']}",
            "X-Request-ID": "essai-0001",
        },
    )
    # Comme gunicorn : le client de test ne passe pas par là où Sentry lit la requête.
    statuses = []
    body = WSGIHandler()(request.environ, lambda status, headers: statuses.append(status))
    b"".join(body)
    body.close()
    assert statuses[0].startswith("500")
    assert_clean(sent)
    [crash] = [event for event in sent if event.get("exception")]
    error = crash["exception"]["values"][-1]
    assert (error["type"], error["value"]) == ("ValueError", "[masqué]")
    assert error["stacktrace"]["frames"]
    assert crash["request"] == {"method": "POST", "url": "http://testserver/api/auth/login/"}
    assert (crash["release"], crash["tags"]["request_id"]) == ("v1.2.3", "essai-0001")
    kinds = [event.get("type") for event in sent]
    assert "transaction" in kinds  # les mesures de durée passent par le même nettoyage


@pytest.mark.django_db
def test_events_name_the_account_by_its_identifier_only(sent, api_client, monkeypatch):
    user = UserFactory(email=SECRETS["email"], last_name=SECRETS["name"])
    access = login(api_client, user.email).json()["access"]
    sent.clear()
    monkeypatch.setattr("apps.accounts.views.MeView.get", lambda *args, **kwargs: 1 / 0)
    api_client.get("/api/auth/me/", headers={"Authorization": f"Bearer {access}"})
    [crash] = [event for event in sent if event.get("exception")]
    assert crash["tags"]["user"] == str(user.pk)
    assert crash["tags"]["school"] == str(user.school_id)
    assert_clean(sent)
    assert "user" not in crash


def test_every_part_of_an_event_is_cleaned():
    event = {
        "message": f"Appel de {SECRETS['phone_plain']}",
        "user": {"email": SECRETS["email"]},
        "request": {
            "url": "https://api.test/x/?q=Ngono",
            "headers": {"Authorization": SECRETS["token"]},
            "cookies": {"a": SECRETS["cookie"]},
            "data": {"password": SECRETS["password"]},
            "env": {"REMOTE_ADDR": "203.0.113.4"},
        },
        "breadcrumbs": {
            "values": [{"message": SECRETS["email"], "data": {"to": SECRETS["phone"]}}]
        },
        "extra": {"sys.argv": ["manage.py", f"--password={SECRETS['password']}"]},
        "exception": {
            "values": [
                {
                    "type": "IntegrityError",
                    "value": "DETAIL: Key (last_name)=(Ngono) already exists.",
                    "stacktrace": {"frames": [{"function": "f", "vars": {"nom": SECRETS["name"]}}]},
                }
            ]
        },
    }
    cleaned = clean_event(event)
    assert_clean([cleaned])
    assert "203.0.113.4" not in repr(cleaned)
    assert cleaned["request"] == {"method": None, "url": "https://api.test/x/"}


def test_nothing_starts_without_a_dsn(monkeypatch):
    monkeypatch.setattr(sentry_sdk, "init", lambda **options: pytest.fail("démarré"))
    assert init_sentry(fake_env(monkeypatch)) is False
    assert init_sentry(fake_env(monkeypatch, SENTRY_DSN="")) is False


def test_safe_defaults(monkeypatch):
    options = sentry_options(fake_env(monkeypatch, SENTRY_DSN="https://k@s.example.test/1"))
    assert options["send_default_pii"] is False
    assert options["max_request_body_size"] == "never"
    assert options["include_local_variables"] is False
    assert options["traces_sample_rate"] <= 0.05
    assert options["release"] is None


def test_production_starts_with_a_dsn():
    result = _run({"SENTRY_DSN": "https://k@127.0.0.1:9/1", "RELEASE": "v1"})
    assert result.returncode == 0, result.stderr
