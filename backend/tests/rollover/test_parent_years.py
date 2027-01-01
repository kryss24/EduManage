"""Années passées dans l'espace parent, et impayés que l'école ne réclame plus."""

import pytest
from rest_framework.test import APIClient

from apps.academics.api.services import activate_academic_year
from apps.academics.models import AcademicYear
from tests.finance.payment_helpers import make_config, make_parent

from .helpers import create, marked, save, start


@pytest.fixture
def pupil(classes):
    return marked(classes["CP1 A"], 14)


@pytest.fixture
def parent(login_as, pupil):
    """Un autre appareil que celui de la direction."""
    client = APIClient()
    access = login_as(client, make_parent(pupil))
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    return client


def read(parent, pupil, page="results", **params):
    return parent.get(f"/api/parent/children/{pupil.pk}/{page}/", params)


def test_the_new_class_appears_once_the_year_is_active(direction, parent, pupil, year):
    create(direction, start(direction))
    before = read(parent, pupil).json()
    assert before["child"]["classroom_name"] == "CP1 A" and len(before["years"]) == 1
    assert before["annual"] == {"average": 14.0, "outcome": None, "next_classroom_name": ""}
    later = AcademicYear.objects.get(label="2027-2028")
    hidden = read(parent, pupil, academic_year=str(later.pk))
    assert hidden.status_code == 404

    activate_academic_year(later)
    now = read(parent, pupil).json()
    assert now["child"]["classroom_name"] == "CP2 A" and now["annual"] is None
    assert [row["label"] for row in now["years"]] == ["2027-2028", "2026-2027"]
    past = read(parent, pupil, academic_year=str(year.pk)).json()
    assert past["annual"]["next_classroom_name"] == "CP2 A"
    assert (past["annual"]["outcome"], len(past["sequences"])) == ("ADMITTED", 6)


def test_waived_debts_are_hidden_and_can_come_back(direction, parent, pupil, year, classes):
    make_config(classes["CP1 A"])
    plan = start(direction)
    assert plan["debts"] == {"students_count": 1, "amount": 150_000}
    save(direction, plan, keep_debts=False, activate=True)
    assert create(direction, plan).json()["is_active"]
    past = {"academic_year": str(year.pk)}
    shown = read(parent, pupil, "tuition", **past).json()
    assert shown["is_waived"] and shown["total_remaining"] == 0 and not shown["installments"]
    url = f"/api/academics/years/{year.pk}/debts/"
    assert direction.put(url, {"waived": False}, format="json").status_code == 200
    shown = read(parent, pupil, "tuition", **past).json()
    assert shown["years"][1]["remaining_amount"] == shown["total_remaining"] == 150_000


def test_debts_of_the_active_year_cannot_be_waived(direction, year):
    url = f"/api/academics/years/{year.pk}/debts/"
    assert direction.put(url, {"waived": True}, format="json").json()["code"] == "year_active"


def test_no_other_route_shows_the_coming_year_or_a_waived_debt(direction, parent, pupil, classes):
    make_config(classes["CP1 A"])
    plan = start(direction)
    save(direction, plan, keep_debts=False)
    created = create(direction, plan).json()["year"]
    past = plan["answers"]["classes"][0]["source"]
    url, params = f"/api/payments/students/{pupil.pk}/status/", {"academic_year": created}
    assert parent.get(url, params).status_code == 404
    assert direction.get(url, params).status_code == 200
    shown = parent.get(f"/api/students/{pupil.pk}/", params).json()
    assert shown["current_enrollment"] is None
    fees = parent.get("/api/fees/configs/", params).json()["results"]
    assert fees == []
    assert parent.get(url).json()["total_remaining"] == 150_000  # l'année court encore
    activate_academic_year(AcademicYear.objects.get(pk=created))
    params = {"academic_year": str(classes["CP1 A"].academic_year_id)}
    account = parent.get(url, params).json()
    assert account["classroom"] == past
    assert (account["total_remaining"], account["installments"]) == (0, [])
    assert direction.get(url, params).json()["total_remaining"] == 150_000
