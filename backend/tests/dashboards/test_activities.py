"""Fil d'activités : lisible, limité à une liste blanche, sans rien de sensible."""

import json
from uuid import uuid4

import pytest
from django.contrib.auth import get_user_model

from apps.core.models import AuditLog
from apps.dashboards.api.activities import LABELS
from tests.academics.student_helpers import create
from tests.factories import SuperAdminFactory, UserFactory
from tests.finance.payment_helpers import cancel, make_config, pay

pytestmark = pytest.mark.django_db

URL = "/api/dashboards/activities/"
DASHBOARD = "/api/dashboards/admin/"


def log(school, user, action="create_student", **fields):
    return AuditLog.objects.create(school=school, user=user, action=action, **fields)


def labels(client):
    return [row["label"] for row in client.get(URL).json()["results"]]


def test_readable_labels(direction, cashier, scene):
    installment = make_config(scene.first)[0]
    payment = pay(cashier, scene.students[0], installment).json()
    assert cancel(direction, payment["id"]).status_code == 200
    shown = labels(direction)
    assert set(shown) >= {
        "Paiement de pension enregistré, CP1",
        "Paiement de pension annulé, CP1",
        "Notes de CP1 publiées, séquence 1",
        "Notes de CP1 soumises, séquence 2",
    }


def test_nothing_sensitive(direction, scene, school):
    created = create(direction, scene.first, last_name="Secretnom").json()
    author = UserFactory(school=school, first_name="", last_name="", email="cache@ecole.test")
    log(school, author, ip_address="203.0.113.9", metadata={"note": "Confidentiel"})
    response = direction.get(URL).json()
    text = json.dumps(response, ensure_ascii=False)
    for secret in ("Secretnom", created["id"], "203.0.113.9", "Confidentiel", "cache@ecole.test"):
        assert secret not in text
    assert set(response["results"][0]) == {"id", "label", "actor_name", "created_at"}
    names = {row["actor_name"] for row in response["results"]}
    assert author.get_role_display() in names


def test_only_listed_actions_of_known_staff(direction, school, other_school):
    staff, root = UserFactory(school=school), SuperAdminFactory()
    log(school, staff, "delete_student")
    for action in ("login_success", "password_changed", "account_locked", "update_user", "new_one"):
        assert action not in LABELS
        log(school, staff, action)
    log(school, root)
    log(school, None)
    log(other_school, UserFactory(school=other_school))
    assert labels(direction) == ["Élève supprimé"]
    assert len(direction.get(DASHBOARD).json()["recent_activities"]) == 1


def test_super_admin_reads_but_never_appears(auth_client, scene, school):
    client = auth_client(SuperAdminFactory())
    headers = {"X-School-Id": str(school.id)}
    before = client.get(URL, headers=headers).json()["count"]
    created = client.post(
        "/api/academics/levels/", {"name": "SIL", "order": 9000}, format="json", headers=headers
    )
    assert created.status_code == 201
    response = client.get(URL, headers=headers).json()
    assert response["count"] == before > 0
    names = {row["actor_name"] for row in response["results"]}
    roots = get_user_model().objects.filter(role="SUPER_ADMIN")
    assert names.isdisjoint(user.get_full_name() for user in roots)


def test_pagination_and_order(direction, school):
    staff = UserFactory(school=school)
    for _ in range(25):
        log(school, staff)
    page = direction.get(URL).json()
    assert (page["count"], len(page["results"])) == (25, 20)
    dates = [row["created_at"] for row in page["results"]]
    assert dates == sorted(dates, reverse=True)
    assert len(direction.get(URL, {"page": 2}).json()["results"]) == 5
    assert len(direction.get(URL, {"page_size": 500}).json()["results"]) == 25
    assert len(direction.get(DASHBOARD).json()["recent_activities"]) == 8


def test_missing_target_keeps_the_line(direction, school):
    log(
        school,
        UserFactory(school=school),
        "record_payment",
        entity_type="Payment",
        entity_id=uuid4(),
    )
    assert labels(direction) == ["Paiement de pension enregistré, classe inconnue"]
