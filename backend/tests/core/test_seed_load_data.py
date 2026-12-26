"""Jeu de données volumineux : complet, cohérent, et impossible en production."""

import pytest
from django.core.management import CommandError, call_command

from apps.accounts.models import User
from apps.finance.models import Payment, Receipt
from apps.grades.models import ClassroomSequence, Grade, ReportCard
from apps.tenants.models import School
from tests.conftest import login
from tests.factories import SchoolFactory

pytestmark = pytest.mark.django_db
PASSWORD = "Une-ecole-de-charge-2026"
SIZES = {"classrooms": 2, "subjects": 4, "students": 6}


@pytest.fixture(autouse=True)
def development(settings, monkeypatch):
    settings.DEBUG = True
    monkeypatch.setenv("SEED_USER_PASSWORD", PASSWORD)


def test_refused_in_production(settings):
    settings.DEBUG = False
    with pytest.raises(CommandError, match="développement"):
        call_command("seed_load_data", **SIZES)
    assert not School.objects.exists()


def test_school_is_complete_and_usable(api_client):
    call_command("seed_load_data", **SIZES)
    assert Grade.objects.count() == 6 * 4 * 6
    assert ReportCard.objects.count() == 6 * 5
    assert ClassroomSequence.objects.filter(status="PUBLISHED").count() == 2 * 5
    assert Payment.objects.count() == Receipt.objects.count() == 6 * 3
    # Les lignes écrites en SQL respectent aussi les règles des modèles.
    for model in (Grade, Payment):
        model.objects.first().full_clean()
    access = login(api_client, "direction@charge.example.test", PASSWORD).json()["access"]
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    dashboard = api_client.get("/api/dashboards/admin/").json()
    assert dashboard["students_count"] == 6


def test_reset_leaves_the_other_schools(settings):
    kept = SchoolFactory(name="Une vraie école")
    call_command("seed_load_data", **SIZES)
    with pytest.raises(CommandError, match="existe déjà"):
        call_command("seed_load_data", **SIZES)
    call_command("seed_load_data", reset=True)
    assert list(School.objects.all()) == [kept]
    assert not User.objects.filter(email__endswith="@charge.example.test").exists()
