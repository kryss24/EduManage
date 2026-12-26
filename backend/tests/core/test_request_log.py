"""Journal des requêtes : identifiant, durée, et aucune donnée personnelle."""

import json
import logging
import re

import pytest

from apps.core.logging import JSONFormatter
from apps.core.redaction import redact, redact_data
from apps.core.request_log import RequestContextFilter, request_context
from tests.academics.student_helpers import make_classroom
from tests.conftest import login
from tests.factories import SuperAdminFactory, UserFactory


@pytest.fixture
def lines():
    """Lignes JSON telles que la production les écrirait."""
    written = []

    class Recorder(logging.Handler):
        def emit(self, record):
            written.append(json.loads(JSONFormatter().format(record)))

    handler = Recorder()
    handler.addFilter(RequestContextFilter())
    loggers = [logging.getLogger(name) for name in ("request", "security", "django.request")]
    for logger in loggers:
        logger.addHandler(handler)
    yield written
    for logger in loggers:
        logger.removeHandler(handler)


@pytest.mark.django_db
def test_one_line_per_request(lines, auth_client, school):
    user = UserFactory(school=school)
    client = auth_client(user)
    classroom = make_classroom(school)
    lines.clear()
    url = f"/api/academics/classrooms/{classroom.id}/"
    response = client.get(f"{url}?nom=Ngono", headers={"X-Request-ID": "mobile-000042"})
    assert response.headers["X-Request-ID"] == "mobile-000042"
    [entry] = lines
    assert entry.pop("duration_ms") >= 0
    assert re.fullmatch(rf"GET {url} 200 \d+ ms", entry.pop("message"))
    assert entry.pop("timestamp")
    assert "<" in entry.pop("route")
    assert entry == {
        "level": "INFO",
        "logger": "request",
        "event": "request",
        "method": "GET",
        "status": 200,
        "request_id": "mobile-000042",
        "user": str(user.id),
        "school": str(school.id),
    }
    assert request_context() == {}


@pytest.mark.django_db
def test_super_admin_line_names_the_school_visited(lines, auth_client, school):
    client = auth_client(SuperAdminFactory())
    lines.clear()
    client.get("/api/academics/classrooms/", headers={"X-School-Id": str(school.id)})
    assert lines[-1]["school"] == str(school.id)


@pytest.mark.django_db
@pytest.mark.parametrize("received", ["", "court", "a" * 65, "x y z 1234", 'id"\\n{"level"'])
def test_unsafe_identifier_is_replaced(api_client, received):
    response = api_client.get("/api/health/", headers={"X-Request-ID": received})
    assert re.fullmatch(r"[0-9a-f]{32}", response.headers["X-Request-ID"])


@pytest.mark.django_db
def test_login_leaves_no_secret(lines, api_client):
    user = UserFactory()
    login(api_client, user.email, "Mauvais-mot-de-passe-1")
    access = login(api_client, user.email).json()["access"]
    refresh = api_client.cookies["edumanage_refresh"].value
    text = json.dumps(lines)
    assert [line["status"] for line in lines if line["logger"] == "request"] == [401, 200]
    for secret in (user.email, "Mauvais-mot-de-passe-1", access, refresh):
        assert secret not in text


@pytest.mark.django_db
def test_crash_is_logged_with_its_identifier(lines, api_client, monkeypatch):
    def explode(*args, **kwargs):
        raise ValueError("compte awa@parents.example")

    monkeypatch.setattr("apps.accounts.views._authenticate", explode)
    response = login(api_client, "awa@parents.example")
    assert response.status_code == 500
    trace = next(line for line in lines if "exc_info" in line)
    request = next(line for line in lines if line["logger"] == "request")
    assert trace["request_id"] == request["request_id"] == response.headers["X-Request-ID"]
    assert request["level"] == "WARNING"
    assert "awa@parents.example" not in json.dumps(lines) and "ValueError" in trace["exc_info"]


@pytest.mark.django_db
def test_probes_are_silent_while_healthy(lines, api_client):
    api_client.get("/api/health/")
    api_client.get("/api/ready/")
    assert lines == []


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("de a.b+c@ex-1.com !", "de [e-mail] !"),
        ("de j***n@ex.com", "de j***n@ex.com"),
        ("tel 699 12 34 56.", "tel [tél]."),
        ("tel +237677123456", "tel [tél]"),
        ("tel 00237 677-123-456", "tel [tél]"),
        ("tel +33 6 12 34 56 78", "tel [tél]"),
        ("Bearer abc.def-ghi", "Bearer [jeton]"),
        ("postgres://ecole:motdepasse@db/x", "postgres://[secret]@db/x"),
        ("password=abc123 suite", "password=[secret] suite"),
        ('{"refresh_token": "a b c"}', '{"refresh_token": [secret]}'),
        ("x\nDETAIL:  Key (nom)=(Ngono) exists.\ny", "x\n[détail masqué]\ny"),
    ],
)
def test_redaction(text, expected):
    assert redact(text) == expected


@pytest.mark.parametrize(
    "text",
    [
        "88888888-0000-4000-8000-000000000001",
        "2026-10-01T08:12:00Z",
        "203.0.113.55",
        "EDU-2026-000123",
        "150000 FCFA",
        "/api/students/6f9619ff-8b86-4011-b42d-00c04fc964ff/",
        "3f2504e04f8941d39a0c0305e82c3301",
    ],
)
def test_technical_values_stay_readable(text):
    assert redact(text) == text


def test_nested_values_are_redacted():
    data = {"a": ["x@y.fr", ("677123456", 3)], "b": None}
    assert redact_data(data) == {"a": ["[e-mail]", ["[tél]", 3]], "b": None}
