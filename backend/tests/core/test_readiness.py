"""`/api/ready/` : vrai seulement si l'API peut vraiment servir."""

import pytest
from django.core.cache import cache
from django.db import connection
from django.db.migrations.recorder import MigrationRecorder

from apps.core.views import HealthCheckView, ReadinessView

URL = "/api/ready/"

pytestmark = pytest.mark.django_db


def test_ready(api_client):
    response = api_client.get(URL)
    assert (response.status_code, response.json()) == (200, {"status": "ready"})


def assert_unavailable(response, caplog, check):
    """La réponse publique ne dit pas pourquoi ; le journal, si."""
    assert (response.status_code, response.json()) == (503, {"status": "unavailable"})
    assert [r.check for r in caplog.records if r.message == "readiness_failed"] == [check]


def test_missing_migration(api_client, security_caplog):
    MigrationRecorder(connection).migration_qs.filter(app="grades").first().delete()
    assert_unavailable(api_client.get(URL), security_caplog, "migrations")


def test_unreachable_database(api_client, security_caplog, monkeypatch):
    def refuse(self):
        raise ConnectionError("hôte interne db:5432")

    monkeypatch.setattr(MigrationRecorder, "applied_migrations", refuse)
    assert_unavailable(api_client.get(URL), security_caplog, "migrations")


def test_unreachable_counters(api_client, security_caplog, monkeypatch):
    monkeypatch.setattr(cache, "get", lambda *args, **kwargs: None, raising=False)
    assert_unavailable(api_client.get(URL), security_caplog, "cache")


def test_probes_are_never_throttled():
    assert HealthCheckView.throttle_classes == ReadinessView.throttle_classes == []
