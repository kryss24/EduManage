"""Toute route de l'API est publique par décision, ou protégée."""

import pytest
from django.core.management import call_command

from apps.accounts.features import FEATURE_MATRIX
from apps.core.management.commands.export_routes import ROUTES_FILE
from apps.core.route_inventory import (
    OTHER_ROUTES,
    PUBLIC_ROUTES,
    api_routes,
    plain_views,
    to_markdown,
)

ROUTES = api_routes("config.urls")


def test_inventory_covers_the_whole_api():
    paths = {route.path for route in ROUTES}
    assert len(paths) > 80 and plain_views("config.urls") == []
    # Aucune exception oubliée dans les listes après la suppression d'une route.
    assert set(PUBLIC_ROUTES) <= paths
    assert set(OTHER_ROUTES) - {"/api/parent/"} <= paths


@pytest.mark.parametrize("route", ROUTES, ids=lambda route: f"{route.method} {route.path}")
def test_every_route_is_public_by_decision_or_protected(route):
    if route.public:
        assert route.path in PUBLIC_ROUTES
    elif route.feature is None:
        assert route.reason, "Route sans fonctionnalité de la matrice : l'expliquer ou la protéger."
    else:
        assert route.feature in FEATURE_MATRIX
    assert route.public or route.roles, "Personne ne peut utiliser cette route."


def test_no_write_is_open_to_every_account():
    """Hors de son propre compte, une écriture suit toujours un rôle."""
    open_writes = {
        route.path
        for route in ROUTES
        if route.method != "GET" and not route.public and len(route.roles) == 5
    }
    assert open_writes == {"/api/auth/logout/", "/api/auth/change-password/"}


def test_document_is_up_to_date():
    message = "Lancer `python manage.py export_routes`, puis valider docs/routes.md."
    assert ROUTES_FILE.read_text(encoding="utf-8") == to_markdown(ROUTES), message


def test_command_writes_the_document(tmp_path):
    target = tmp_path / "routes.md"
    call_command("export_routes", output=target)
    assert target.read_text(encoding="utf-8") == to_markdown(ROUTES)
