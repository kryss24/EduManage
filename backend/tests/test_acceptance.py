"""Critères de recette qui traversent plusieurs modules (docs/recette-backend.md)."""

import time

import pytest
from django.contrib.auth.hashers import make_password
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.core.demo.load import DOMAIN, seed_load_school
from apps.core.models import AuditLog
from config.settings.base import PASSWORD_HASHERS
from tests.academics.student_helpers import make_classroom
from tests.conftest import login
from tests.factories import LevelFactory, UserFactory
from tests.grades.grade_helpers import make_sequence, make_subject

pytestmark = pytest.mark.django_db
PASSWORD = "Une-ecole-de-charge-2026"

DIRECTION_PAGES = [
    "/api/dashboards/admin/",
    "/api/students/",
    "/api/students/?search=Nom12",
    "/api/teachers/",
    "/api/subjects/",
    "/api/academics/classrooms/",
    "/api/grades/records/",
    "/api/grades/subject-statuses/",
    "/api/grades/workflow/",
    "/api/report-cards/",
]
CASHIER_PAGES = [
    "/api/payments/",
    "/api/payments/students/",
    "/api/payments/summary/",
    "/api/fees/overview/",
    "/api/reports/recovery/",
    "/api/reports/unpaid/",
]


def client_for(local_part):
    client = APIClient()
    access = login(client, f"{local_part}@{DOMAIN}", PASSWORD).json()["access"]
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    return client


def best_time(call, limit=0.5, tries=10):
    """Le meilleur essai mesure le code, pas la charge de la machine à cet instant."""
    best = float("inf")
    for _ in range(tries):
        start = time.perf_counter()
        assert call().status_code == 200
        best = min(best, time.perf_counter() - start)
        if best < limit:
            break
    return best


@pytest.mark.performance
def test_AUTH_01_main_pages_answer_in_time_for_a_large_school(settings):
    """600 élèves et 72 000 notes ; mot de passe vérifié comme en production."""
    seed_load_school(PASSWORD)
    direction, cashier = client_for("direction"), client_for("caisse")
    times = {url: best_time(lambda url=url: direction.get(url)) for url in DIRECTION_PAGES}
    times |= {url: best_time(lambda url=url: cashier.get(url)) for url in CASHIER_PAGES}
    slow = {url: f"{seconds * 1000:.0f} ms" for url, seconds in times.items() if seconds > 0.5}
    assert not slow

    settings.PASSWORD_HASHERS = PASSWORD_HASHERS
    user = User.objects.get(email=f"direction@{DOMAIN}")
    User.objects.filter(pk=user.pk).update(password=make_password(PASSWORD))
    connection_time = best_time(lambda: login(APIClient(), user.email, PASSWORD))
    # La part du serveur dans les 3 secondes demandées.
    assert connection_time + times["/api/dashboards/admin/"] < 1.5


def test_main_pages_do_not_grow_queries(django_assert_max_num_queries):
    """Même nombre de requêtes SQL, que l'école soit petite ou grande."""
    seed_load_school(PASSWORD, classrooms=6, subjects=6, students=60)
    for account, pages in (("direction", DIRECTION_PAGES), ("caisse", CASHIER_PAGES)):
        client = client_for(account)
        for url in pages:
            limit = 24 if "dashboards" in url else 16
            with django_assert_max_num_queries(limit, info=url):
                assert client.get(url).status_code == 200


def test_SEC_02_every_deletion_is_audited(auth_client, school):
    director = UserFactory(school=school)
    client = auth_client(director)
    room = make_classroom(school)
    subject = make_subject(room)
    sequence = make_sequence(room.academic_year)
    level = LevelFactory(school=school)
    deletions = [
        ("delete_subject", f"/api/subjects/{subject.pk}/", subject),
        ("delete_teacher", f"/api/teachers/{subject.teacher_id}/", subject.teacher),
        ("delete_sequence", f"/api/academics/sequences/{sequence.pk}/", sequence),
        ("delete_level", f"/api/academics/levels/{level.pk}/", level),
    ]
    room.classroom_teachers.all().delete()
    for action, url, target in deletions:
        response = client.delete(url)
        assert response.status_code == 204, (url, response.content)
        entry = AuditLog.objects.get(action=action)
        assert (entry.entity_id, entry.user, entry.school) == (str(target.pk), director, school)
        assert entry.ip_address
