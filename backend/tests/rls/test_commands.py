"""Tâches et commandes sous le rôle restreint, et réglages de connexion."""

from datetime import timedelta

import environ
import pytest
from django.core.management import CommandError, call_command
from django.utils import timezone

from apps.communications.models import Notification
from config.databases import CACHE_ALIAS, CacheRouter, build_databases
from tests.factories import UserFactory
from tests.rls_testkit import restricted_role


@pytest.mark.django_db(transaction=True)
def test_the_cleanup_serves_every_school(enforced, school, other_school):
    for owner in (school, other_school):
        Notification.objects.create(
            school=owner,
            user=UserFactory(school=owner, role="PARENT"),
            event="x",
            title="x",
            message="x",
            category="GENERAL",
        )
    Notification.objects.update(created_at=timezone.now() - timedelta(days=400))
    with restricted_role():
        call_command("delete_old_notifications")
    assert not Notification.objects.exists()


@pytest.mark.django_db(transaction=True)
def test_the_first_super_admin_can_be_created(enforced, settings):
    settings.SUPERADMIN_EMAIL = "chef@example.test"
    settings.SUPERADMIN_PASSWORD = "Un-mot-de-passe-solide-2026"
    with restricted_role():
        call_command("bootstrap_superadmin")


@pytest.mark.django_db
def test_check_rls_accepts_the_restricted_role(enforced, capsys):
    with restricted_role():
        call_command("check_rls")
    assert "Isolation active" in capsys.readouterr().out


@pytest.mark.django_db
def test_check_rls_refuses_a_superuser_and_a_disabled_setting(settings):
    settings.RLS_ENFORCED = False
    with pytest.raises(CommandError) as error:
        call_command("check_rls")
    assert "super-utilisateur" in str(error.value)
    assert "RLS_ENFORCED est faux" in str(error.value)


def _env(monkeypatch, **values):
    monkeypatch.delenv("DB_OWNER_COMMAND", raising=False)
    monkeypatch.setenv("DATABASE_URL", "postgres://app@h/base")
    for name, value in values.items():
        monkeypatch.setenv(name, value)
    return environ.Env()


def test_without_rls_the_connection_sees_everything(monkeypatch):
    databases = build_databases(_env(monkeypatch), rls_enforced=False)
    assert databases["default"]["OPTIONS"]["options"] == "-c app.bypass_rls=on"
    assert CACHE_ALIAS not in databases


def test_with_rls_the_application_never_starts_with_a_bypass(monkeypatch):
    env = _env(monkeypatch, DATABASE_MIGRATE_URL="postgres://owner@h/base")
    databases = build_databases(env, rls_enforced=True)
    assert databases["default"]["USER"] == "app"
    assert "bypass" not in str(databases)


def test_owner_commands_use_the_owner(monkeypatch):
    env = _env(monkeypatch, DATABASE_MIGRATE_URL="postgres://owner@h/base", DB_OWNER_COMMAND="True")
    default = build_databases(env, rls_enforced=True)["default"]
    assert (default["USER"], default["OPTIONS"]["options"]) == ("owner", "-c app.bypass_rls=on")


def test_owner_commands_without_a_second_address(monkeypatch):
    env = _env(monkeypatch, DB_OWNER_COMMAND="True")
    assert build_databases(env, rls_enforced=True)["default"]["USER"] == "app"


def test_only_the_cache_leaves_the_request_transaction():
    class Entry:
        class _meta:
            app_label = "django_cache"

    assert CacheRouter().db_for_write(Entry) == CACHE_ALIAS
    assert CacheRouter().db_for_read(Notification) is None
