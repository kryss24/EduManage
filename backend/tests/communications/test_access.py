"""Droits, offre, isolation et porte unique `children_of`."""

import ast
import uuid
from pathlib import Path

import pytest
from django.urls import get_resolver

from apps.academics.models import Student
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import SchoolFactory, SuperAdminFactory, UserFactory
from tests.finance.payment_helpers import make_parent

from .helpers import CHILDREN, MESSAGES, NOTICES, NOTIFICATIONS, PROFILE, SUPPORT, UNREAD, listed
from .schools_helpers import REQUESTS, SCHOOLS

pytestmark = pytest.mark.django_db

ID = uuid.UUID(int=1)
CONSENTS = "/api/parent/consents/"
PARENT_ROUTES = [
    ("get", "/api/parent/alerts/"),
    ("get", CHILDREN),
    ("get", f"{CHILDREN}{ID}/overview/"),
    ("get", f"{CHILDREN}{ID}/results/"),
    ("get", f"{CHILDREN}{ID}/tuition/"),
    ("get", f"{CHILDREN}{ID}/timetable/"),
    ("get", f"{CHILDREN}{ID}/attendance/"),
    ("post", f"{CHILDREN}{ID}/absence-reasons/"),
    ("get", NOTIFICATIONS),
    ("get", UNREAD),
    ("post", f"{NOTIFICATIONS}{ID}/read/"),
    ("post", f"{NOTIFICATIONS}read-all/"),
    ("get", MESSAGES),
    ("post", MESSAGES),
    ("get", f"{MESSAGES}{ID}/"),
    ("post", f"{MESSAGES}{ID}/messages/"),
    ("post", f"{MESSAGES}{ID}/resolve/"),
    ("get", PROFILE),
    ("patch", PROFILE),
]
# Un droit du parent : il garde son accord et son refus quelle que soit l'offre de l'école.
CONSENT_ROUTES = [("get", CONSENTS), ("patch", CONSENTS)]
# Ouvertes au parent qui n'a plus d'école active : il peut répondre à une demande.
# Un enseignant aussi peut y répondre, depuis son espace : 404 s'il n'en a pas reçu.
ANSWER_ROUTES = [
    ("get", SCHOOLS),
    ("post", f"{REQUESTS}{ID}/accept/"),
    ("post", f"{REQUESTS}{ID}/refuse/"),
]
# Statut attendu par rôle, sans corps : 400 = droit accordé, données manquantes.
MATRIX = [
    # méthode, route, direction, enseignant, parent, caissier
    ("get", SUPPORT, 200, 403, 403, 403),
    ("get", f"{SUPPORT}{ID}/", 404, 403, 403, 403),
    ("post", f"{SUPPORT}{ID}/messages/", 404, 403, 403, 403),
    ("post", f"{SUPPORT}{ID}/resolve/", 404, 403, 403, 403),
    ("get", f"{MESSAGES}{ID}/", 403, 403, 404, 403),
    ("post", f"{MESSAGES}{ID}/messages/", 403, 403, 404, 403),
    ("post", f"{MESSAGES}{ID}/resolve/", 403, 403, 404, 403),
    ("get", NOTICES, 200, 200, 200, 403),
    ("post", NOTICES, 400, 400, 403, 403),
    ("patch", f"{NOTICES}{ID}/", 404, 404, 403, 403),
    ("delete", f"{NOTICES}{ID}/", 404, 404, 403, 403),
    ("post", f"{NOTICES}{ID}/publish/", 404, 403, 403, 403),
    ("post", f"{NOTICES}{ID}/reject/", 404, 403, 403, 403),
]


def call(client, method, url, **kwargs):
    return getattr(client, method)(url, {}, format="json", **kwargs)


def test_rights_matrix(auth_client, school):
    roles = ("SCHOOL_ADMIN", "TEACHER", "PARENT", "CASHIER")
    clients = [auth_client(UserFactory(school=school, role=role)) for role in roles]
    for method, url, *expected in MATRIX:
        statuses = [call(client, method, url).status_code for client in clients]
        assert statuses == expected, (method, url)


def test_parent_routes_are_for_parents_only(auth_client, api_client, school):
    head = {"X-School-Id": str(school.id)}
    staff = [
        auth_client(UserFactory(school=school, role=role))
        for role in ("SCHOOL_ADMIN", "TEACHER", "CASHIER")
    ]
    superadmin = auth_client(SuperAdminFactory())
    for method, url in [*PARENT_ROUTES, *ANSWER_ROUTES, *CONSENT_ROUTES]:
        assert call(api_client, method, url).status_code == 401, url
        assert call(superadmin, method, url, headers=head).status_code == 403, url
        statuses = [call(client, method, url).status_code for client in staff]
        is_answer = url.startswith(REQUESTS)
        assert statuses == [404 if is_answer else 403] * 3, url


def test_starter_parents_read_but_do_not_write(parent, child, direction, school):
    school.plan = "STARTER"
    school.save()
    assert parent.get(SCHOOLS).json()["results"][0]["can_message"] is False
    assert parent.get(f"{CHILDREN}{child.id}/tuition/").status_code == 200
    message = {"subject": "Bonjour", "description": "Question", "student": str(child.id)}
    for response in (
        parent.post(MESSAGES, message, format="json"),
        direction.post(NOTICES, {"message": "Bonjour"}, format="json"),
    ):
        assert response.status_code == 403
        assert response.json()["code"] == "plan_feature_unavailable"
    assert listed(direction) == []  # l'historique reste lisible


def test_inactive_school(parent, school):
    school.is_active = False
    school.save()
    for method, url in PARENT_ROUTES:
        assert call(parent, method, url).status_code == 403, url


def test_the_route_table_is_complete():
    """Une route `parent/*` ajoutée sans être testée ici fait échouer ce test."""
    names = {name for name in get_resolver().reverse_dict if str(name).startswith("parent-")}
    assert len(names) == len({url for _, url in [*PARENT_ROUTES, *ANSWER_ROUTES, *CONSENT_ROUTES]})


def test_no_child_is_reached_without_children_of(parent, child, published, monkeypatch):
    """Porte fermée, plus aucune route `parent/*` ne donne accès à l'enfant."""
    pages = [
        f"{CHILDREN}{child.id}/{page}/" for page in ("overview", "results", "tuition", "attendance")
    ]
    assert all(parent.get(url).status_code == 200 for url in pages)
    for module in ("children", "api.parent_views"):
        monkeypatch.setattr(
            f"apps.communications.{module}.children_of", lambda user: Student.objects.none()
        )
    assert all(parent.get(url).status_code == 404 for url in pages)
    assert parent.get(CHILDREN).json() == {"results": []}
    assert parent.get(PROFILE).json()["children_count"] == 0
    body = {"subject": "Horaires", "description": "Bonjour", "student": str(child.id)}
    assert parent.post(MESSAGES, body, format="json").status_code == 404


def test_parent_modules_do_not_look_up_students_themselves():
    api = Path(__file__).resolve().parents[2] / "apps/communications/api"
    forbidden = {"Student", "StudentGuardian", "Guardian", "students_visible_to"}
    for name in (
        "parent_views",
        "attendance_views",
        "parent_queries",
        "notification_views",
        "support_services",
    ):
        tree = ast.parse((api / f"{name}.py").read_text())
        imported = {
            alias.name
            for node in ast.walk(tree)
            if isinstance(node, ast.ImportFrom)
            for alias in node.names
        }
        assert not imported & forbidden, name


def test_other_children_are_unknown(parent, students, published):
    """Même réponse pour un autre élève de la classe, une autre école ou rien."""
    elsewhere = make_student(make_classroom(SchoolFactory(plan="STANDARD")))
    for student_id in (students[1].id, elsewhere.id, uuid.uuid4()):
        for page in ("overview", "results", "tuition"):
            response = parent.get(f"{CHILDREN}{student_id}/{page}/")
            assert response.status_code == 404
            assert response.json() == {"detail": "Élève introuvable."}


def test_a_detached_parent_loses_access(parent, child):
    assert parent.get(CHILDREN).json()["results"] != []
    child.student_guardians.all().delete()
    assert parent.get(CHILDREN).json()["results"] == []
    assert parent.get(f"{CHILDREN}{child.id}/overview/").status_code == 404


def test_isolation_between_schools(auth_client, direction, teacher, parent, classroom):
    school = SchoolFactory(plan="STANDARD")
    far_class = make_classroom(school)
    far_parent = auth_client(make_parent(make_student(far_class)))
    far_direction = auth_client(UserFactory(school=school))
    message = {"subject": "Horaires", "description": "Bonjour"}
    support = far_parent.post(MESSAGES, message, format="json").json()["id"]
    notice = far_direction.post(NOTICES, {"message": "Bonjour"}, format="json").json()
    assert listed(direction, SUPPORT) == listed(direction) == listed(parent) == []
    version = {"updated_at": notice["updated_at"], "reason": "Non", "body": "Oui"}
    for method, url in [
        ("get", f"{SUPPORT}{support}/"),
        ("post", f"{SUPPORT}{support}/messages/"),
        ("post", f"{SUPPORT}{support}/resolve/"),
        ("patch", f"{NOTICES}{notice['id']}/"),
        ("delete", f"{NOTICES}{notice['id']}/"),
        ("post", f"{NOTICES}{notice['id']}/publish/"),
        ("post", f"{NOTICES}{notice['id']}/reject/"),
    ]:
        assert getattr(direction, method)(url, version, format="json").status_code == 404, url
    for client in (direction, teacher):
        body = {"message": "Bonjour", "classroom": str(far_class.id)}
        response = client.post(NOTICES, body, format="json")
        assert (response.status_code, list(response.json())) == (400, ["classroom"])
