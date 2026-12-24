"""Tests de la matrice des droits pour les endpoints /api/academics/.

Paramétré : (5 rôles + anonyme) × 4 ressources × méthodes et actions.
Comparé à un tableau écrit en dur dans le test (401 / 403 / 200 / 201 / 204 attendus).
"""

import datetime

import pytest

from apps.accounts.models import User
from tests.factories import (
    AcademicYearFactory,
    ClassroomFactory,
    ClassroomTeacherFactory,
    LevelFactory,
    SchoolFactory,
    SequenceFactory,
    SuperAdminFactory,
    TeacherFactory,
    UserFactory,
)

pytestmark = pytest.mark.django_db


# Matrice attendue écrite en dur : (role_name, resource, action, expected_status)
# Rôles : "ANONYMOUS", "CASHIER", "PARENT", "TEACHER", "SCHOOL_ADMIN", "SUPER_ADMIN"
# Ressources : "years", "sequences", "levels", "classrooms"
# Actions : "list", "detail", "create", "update", "delete",
#           "activate", "archive", "generate_sequences"

ACTIONS_BY_RESOURCE = {
    "years": [
        "list",
        "detail",
        "create",
        "update",
        "delete",
        "activate",
        "archive",
        "generate_sequences",
    ],
    "sequences": ["list", "detail", "create", "update", "delete"],
    "levels": ["list", "detail", "create", "update", "delete"],
    "classrooms": ["list", "detail", "create", "update", "delete"],
}


def _get_expected_status(role: str, action: str) -> int:
    if role == "ANONYMOUS":
        return 401

    if role in ("CASHIER", "PARENT"):
        return 403

    if role == "TEACHER":
        if action in ("list", "detail"):
            return 200
        return 403

    if role in ("SCHOOL_ADMIN", "SUPER_ADMIN"):
        if action in ("list", "detail", "activate", "archive"):
            return 200
        if action in ("create", "generate_sequences"):
            return 201
        if action == "delete":
            return 204
        if action == "update":
            return 200

    raise ValueError(f"Combinaison inconnue {role} / {action}")


MATRIX_CASES = []
for role in ["ANONYMOUS", "CASHIER", "PARENT", "TEACHER", "SCHOOL_ADMIN", "SUPER_ADMIN"]:
    for resource, actions in ACTIONS_BY_RESOURCE.items():
        for action in actions:
            expected = _get_expected_status(role, action)
            MATRIX_CASES.append((role, resource, action, expected))


def _client_for(role, school, api_client, login_as):
    """Client connecté avec `role`, son utilisateur et ses en-têtes."""
    if role == "ANONYMOUS":
        return api_client, None, {}
    if role == "SUPER_ADMIN":
        user, headers = SuperAdminFactory(), {"X-School-Id": str(school.id)}
    else:
        user, headers = UserFactory(role=getattr(User.Role, role), school=school), {}
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_as(api_client, user)}")
    return api_client, user, headers


def _year(school, year):
    return AcademicYearFactory(
        school=school,
        start_date=datetime.date(year, 1, 1),
        end_date=datetime.date(year, 12, 31),
    )


def _school_data(school):
    """Un objet de chaque ressource, reliés entre eux."""
    year = AcademicYearFactory(
        school=school, start_date=datetime.date(2025, 9, 1), end_date=datetime.date(2026, 6, 30)
    )
    level = LevelFactory(school=school)
    return {
        "years": year,
        "sequences": SequenceFactory(
            academic_year=year,
            school=school,
            number=1,
            start_date=datetime.date(2025, 9, 1),
            end_date=datetime.date(2025, 10, 15),
        ),
        "levels": level,
        "classrooms": ClassroomFactory(academic_year=year, level=level, school=school),
    }


def _create_payload(resource, data):
    return {
        "years": {"label": "2030-2031", "start_date": "2030-09-01", "end_date": "2031-06-30"},
        "sequences": {
            "academic_year": str(data["years"].id),
            "number": 2,
            "start_date": "2025-10-16",
            "end_date": "2025-11-30",
        },
        "levels": {"name": "SIL", "order": 99},
        "classrooms": {
            "academic_year": str(data["years"].id),
            "level": str(data["levels"].id),
            "name": "SIL A",
        },
    }[resource]


UPDATE_PAYLOADS = {
    "years": {"label": "2025-2026 Bis"},
    "sequences": {"end_date": "2025-10-14"},
    "levels": {"name": "Niveau Modifié"},
    "classrooms": {"name": "Classe Modifiée"},
}

SEQUENCE_PERIODS = [
    {"start_date": "2040-01-01", "end_date": "2040-02-15"},
    {"start_date": "2040-02-16", "end_date": "2040-03-31"},
    {"start_date": "2040-04-01", "end_date": "2040-05-15"},
    {"start_date": "2040-05-16", "end_date": "2040-06-30"},
    {"start_date": "2040-07-01", "end_date": "2040-08-15"},
    {"start_date": "2040-08-16", "end_date": "2040-09-30"},
]


def _deletable(resource, data, school, teacher):
    """Objet sans dépendance, donc supprimable par un administrateur."""
    if resource == "years":
        return _year(school, 2035)
    if resource == "sequences":
        return SequenceFactory(
            academic_year=data["years"],
            school=school,
            number=2,
            start_date=datetime.date(2025, 10, 16),
            end_date=datetime.date(2025, 11, 30),
        )
    if resource == "levels":
        return LevelFactory(school=school)
    classroom = ClassroomFactory(academic_year=data["years"], level=data["levels"], school=school)
    if teacher:
        ClassroomTeacherFactory(classroom=classroom, teacher=teacher)
    return classroom


def _prepare_request(resource, action, data, school, teacher):
    """Méthode, URL et corps de la requête correspondant à `action`."""
    url = f"/api/academics/{resource}/"
    if action == "list":
        return "get", url, None
    if action == "detail":
        return "get", f"{url}{data[resource].id}/", None
    if action == "create":
        return "post", url, _create_payload(resource, data)
    if action == "update":
        return "patch", f"{url}{data[resource].id}/", UPDATE_PAYLOADS[resource]
    if action == "delete":
        return "delete", f"{url}{_deletable(resource, data, school, teacher).id}/", None
    target = _year(school, 2040)
    body = SEQUENCE_PERIODS if action == "generate_sequences" else None
    return "post", f"{url}{target.id}/{action.replace('_', '-')}/", body


@pytest.mark.parametrize("role,resource,action,expected_status", MATRIX_CASES)
def test_AUTH_02_permissions_matrix(role, resource, action, expected_status, api_client, login_as):
    school = SchoolFactory()
    client, user, headers = _client_for(role, school, api_client, login_as)
    data = _school_data(school)

    # Un enseignant ne voit que ses classes : l'affecter pour tester le détail.
    teacher = None
    if role == "TEACHER":
        teacher = TeacherFactory(user=user, school=school)
        ClassroomTeacherFactory(classroom=data["classrooms"], teacher=teacher)

    method, url, body = _prepare_request(resource, action, data, school, teacher)
    response = getattr(client, method)(url, body, format="json", headers=headers)
    assert response.status_code == expected_status, response.content
