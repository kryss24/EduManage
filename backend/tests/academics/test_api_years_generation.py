"""Années scolaires : génération des séquences et activations concurrentes."""

import datetime
from concurrent.futures import ThreadPoolExecutor

import pytest

from apps.accounts.models import User
from tests.factories import (
    AcademicYearFactory,
    SchoolFactory,
    UserFactory,
)

pytestmark = pytest.mark.django_db


def test_YEARS_generate_sequences_flow(auth_client):
    """Action generate-sequences : validation des 6 plages, atomicité, unicité."""
    school = SchoolFactory()
    admin = UserFactory(role=User.Role.SCHOOL_ADMIN, school=school)
    client = auth_client(admin)

    year = AcademicYearFactory(
        school=school,
        label="2030-2031",
        start_date=datetime.date(2030, 9, 1),
        end_date=datetime.date(2031, 6, 30),
    )

    valid_periods = [
        {"start_date": "2030-09-01", "end_date": "2030-10-15"},
        {"start_date": "2030-10-16", "end_date": "2030-11-30"},
        {"start_date": "2030-12-01", "end_date": "2031-01-31"},
        {"start_date": "2031-02-01", "end_date": "2031-03-15"},
        {"start_date": "2031-03-16", "end_date": "2031-04-30"},
        {"start_date": "2031-05-01", "end_date": "2031-06-30"},
    ]

    # Moins de 6 plages -> 400
    res_5 = client.post(
        f"/api/academics/years/{year.id}/generate-sequences/", valid_periods[:5], format="json"
    )
    assert res_5.status_code == 400

    # Plus de 6 plages -> 400
    res_7 = client.post(
        f"/api/academics/years/{year.id}/generate-sequences/",
        valid_periods + [{"start_date": "2031-07-01", "end_date": "2031-07-31"}],
        format="json",
    )
    assert res_7.status_code == 400

    # Plage hors de l'année (séquence 1 commence trop tôt) -> 400 indiquant la séquence 1
    bad_periods = [dict(p) for p in valid_periods]
    bad_periods[0] = {"start_date": "2030-08-15", "end_date": "2030-10-15"}
    res_bad1 = client.post(
        f"/api/academics/years/{year.id}/generate-sequences/", bad_periods, format="json"
    )
    assert res_bad1.status_code == 400
    assert "1" in str(res_bad1.json())
    assert year.sequences.count() == 0  # Atomicité : rien n'a été créé

    # Ordre incorrect (séquence 4 avant la fin de la séquence 3) -> 400 indiquant la séquence 4
    bad_order_periods = [dict(p) for p in valid_periods]
    bad_order_periods[3] = {"start_date": "2031-01-15", "end_date": "2031-03-15"}
    res_bad4 = client.post(
        f"/api/academics/years/{year.id}/generate-sequences/", bad_order_periods, format="json"
    )
    assert res_bad4.status_code == 400
    assert "4" in str(res_bad4.json())
    assert year.sequences.count() == 0  # Atomicité

    # Génération valide -> 201 avec 6 séquences
    res_ok = client.post(
        f"/api/academics/years/{year.id}/generate-sequences/", valid_periods, format="json"
    )
    assert res_ok.status_code == 201
    created_seqs = res_ok.json()
    assert len(created_seqs) == 6
    assert [s["number"] for s in created_seqs] == [1, 2, 3, 4, 5, 6]
    assert [s["trimester"] for s in created_seqs] == [1, 1, 2, 2, 3, 3]

    # Re-générer alors que des séquences existent -> 409
    res_exist = client.post(
        f"/api/academics/years/{year.id}/generate-sequences/", valid_periods, format="json"
    )
    assert res_exist.status_code == 409


@pytest.mark.django_db(transaction=True)
def test_YEARS_activate_concurrency():
    """Test de concurrence sur activate_academic_year : une seule année active garantie."""
    from django.db import connection

    from apps.academics.api.services import activate_academic_year
    from apps.academics.models import AcademicYear

    school = SchoolFactory()
    year_a = AcademicYearFactory(
        school=school,
        label="2032-2033",
        start_date=datetime.date(2032, 9, 1),
        end_date=datetime.date(2033, 6, 30),
    )
    year_b = AcademicYearFactory(
        school=school,
        label="2033-2034",
        start_date=datetime.date(2033, 9, 1),
        end_date=datetime.date(2034, 6, 30),
    )

    def do_activate(year_id):
        try:
            y = AcademicYear.objects.get(id=year_id)
            activate_academic_year(y)
        finally:
            connection.close()

    with ThreadPoolExecutor(max_workers=2) as executor:
        f1 = executor.submit(do_activate, year_a.id)
        f2 = executor.submit(do_activate, year_b.id)
        f1.result()
        f2.result()

    active_count = AcademicYear.objects.filter(school=school, is_active=True).count()
    assert active_count == 1
