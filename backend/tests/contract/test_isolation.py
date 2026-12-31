"""SEC-01, route par route : rien de l'autre école, ni dans une liste, ni par son identifiant."""

import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.core.route_inventory import api_routes
from tests.contract.checks import UUID
from tests.contract.world import PATHS

pytestmark = pytest.mark.django_db

ROLES = (User.Role.SCHOOL_ADMIN, User.Role.TEACHER, User.Role.PARENT)
# Créés par une action de l'école, donc absents des données de démonstration.
EMPTY_AT_FIRST = {"/api/documents/exports/"}
# Tenues par EduManage, sans école à laquelle les rattacher.
# Un téléphone appartient à un compte (tests/alerts/test_devices.py).
WITHOUT_SCHOOL = {"/api/schools/", "/api/licences/", "/api/parent/alerts/devices/"}
# Listes qui demandent d'abord une vue : ici, une classe qui a des cours.
NEEDS_CLASSROOM = {"/api/timetable/entries/"}
# Liste d'un seul jour : ici, un jour où les deux écoles ont fait un appel.
NEEDS_DAY = {"/api/attendance/roll-calls/"}
OBJECT_ROUTES = [
    (route.method, prefix, route.path.split("}", 1)[1], next(r for r in ROLES if r in route.roles))
    for route in api_routes()
    for prefix in PATHS
    if route.path.startswith((f"{prefix}{{pk}}/", f"{prefix}{{id}}/"))
    and prefix not in EMPTY_AT_FIRST | WITHOUT_SCHOOL
]
LISTS = [
    (route.path, role)
    for route in api_routes()
    if route.method == "GET" and route.path in PATHS and route.path not in WITHOUT_SCHOOL
    for role in ROLES
    if role in route.roles
]


def client_for(world, role):
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=world.headers(role)["Authorization"])
    return client


@pytest.mark.parametrize(("path", "role"), LISTS)
def test_a_list_shows_one_school_only(world, path, role):
    params = {"page_size": 100}
    if path in NEEDS_CLASSROOM:
        lesson = PATHS[path].objects.filter(school=world.school).first()
        params = {"classroom": str(lesson.classroom_id)}
    if path in NEEDS_DAY:
        calls = PATHS[path].objects
        abroad = calls.filter(school=world.other).values("date")
        params = {"date": str(calls.filter(school=world.school, date__in=abroad).first().date)}
    response = client_for(world, role).get(path, params)
    assert response.status_code == 200
    if role == User.Role.SCHOOL_ADMIN:
        assert response.json()["results"], "liste vide : ce test ne prouverait rien"
    assert not world.foreign_ids.intersection(UUID.findall(response.content.decode()))


@pytest.mark.parametrize(("method", "prefix", "rest", "role"), OBJECT_ROUTES)
def test_an_object_of_another_school_does_not_exist(world, method, prefix, rest, role):
    foreign = PATHS[prefix].objects.filter(school=world.other).first()
    assert foreign is not None, "aucun objet dans l'autre école : ce test ne prouverait rien"
    before = list(PATHS[prefix].objects.filter(pk=foreign.pk).values())
    url = f"{prefix}{foreign.pk}{rest}"
    response = client_for(world, role).generic(method, url, b"{}", "application/json")
    assert response.status_code == 404, response.content
    assert list(PATHS[prefix].objects.filter(pk=foreign.pk).values()) == before
