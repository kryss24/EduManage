"""Chaque opération de l'API, avec un vrai compte de chaque rôle (docs/tests-contrat.md)."""

import pytest
from hypothesis import HealthCheck, Phase, given, settings
from schemathesis import GenerationMode

from apps.accounts.models import User
from apps.core.route_inventory import api_routes
from tests.contract.checks import STANDARD, assert_no_foreign_id, assert_no_technical_detail
from tests.contract.known_failures import KNOWN_FAILURES
from tests.contract.world import undone

pytestmark = [pytest.mark.django_db, pytest.mark.contract]
ROUTES = {f"{route.method} {route.path.replace('{pk}', '{id}')}": route for route in api_routes()}
MODES = {"valide": GenerationMode.POSITIVE, "malformee": GenerationMode.NEGATIVE}
WITHOUT_INPUT = {
    "GET /api/health/",
    "GET /api/ready/",
    "GET /api/publisher/",
    "POST /api/auth/refresh/",
}
# Réservées au super administrateur, qui voit toutes les écoles.
ALL_SCHOOLS = ("/api/schools/", "/api/dashboards/platform/")


def scenarios():
    """Un rôle refusé l'est avant l'examen de sa requête : inutile de la déformer."""
    for label, route in ROUTES.items():
        for role in [User.Role.SCHOOL_ADMIN.value] if route.public else User.Role.values:
            allowed = route.public or role in route.roles
            for mode in MODES if allowed and label not in WITHOUT_INPUT else ["valide"]:
                reason = KNOWN_FAILURES.get(label)
                marks = pytest.mark.xfail(reason=reason, strict=True) if reason else ()
                yield pytest.param(label, role, mode, marks=marks)


def is_open_to_all(case) -> bool:
    """Seul droit qui dépend de l'adresse exacte : le logo."""
    return case.path_parameters.get("kind") == "logo" and case.method == "GET"


@pytest.mark.parametrize(("label", "role", "mode"), list(scenarios()))
def test_operation(api, world, label, role, mode):
    method, path = label.split(" ", 1)
    route = ROUTES[label]
    allowed = route.public or role in route.roles
    headers = world.headers(role)

    @settings(
        max_examples=12 if allowed else 2,
        derandomize=True,
        database=None,
        deadline=None,
        phases=[Phase.generate],
        suppress_health_check=list(HealthCheck),
    )
    @given(case=api[path][method].as_strategy(generation_mode=MODES[mode]))
    def every_request(case):
        with undone():
            response = case.call(headers=headers)
        case.validate_response(response, checks=STANDARD)
        assert_no_technical_detail(case, response)
        if not path.startswith(ALL_SCHOOLS):
            assert_no_foreign_id(case, response, world.foreign_ids)
        if not allowed and not is_open_to_all(case):
            assert response.status_code in (400, 403, 404), "rôle non autorisé"

    every_request()
