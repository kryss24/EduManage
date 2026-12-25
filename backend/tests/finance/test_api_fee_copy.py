"""Copie d'une pension vers d'autres classes."""

import uuid

import pytest

from apps.core.models import AuditLog
from apps.finance.models import FeeConfig
from tests.academics.student_helpers import make_classroom
from tests.factories import AcademicYearFactory, UserFactory

from .fee_helpers import SCHEDULE, copy, put

pytestmark = pytest.mark.django_db


@pytest.fixture
def source(school):
    return make_classroom(school)


@pytest.fixture
def direction(auth_client, school, source):
    client = auth_client(UserFactory(school=school))
    assert put(client, source).status_code == 200
    return client


def test_copy_to_several_classes(direction, school, source):
    targets = [make_classroom(school, name) for name in ("CP2", "CE1")]
    response = copy(direction, source, [*targets, source, targets[0]])
    assert response.status_code == 200
    result = response.json()
    assert result["copied_count"] == 2
    assert [c["classroom_name"] for c in result["configs"]] == ["CE1", "CP2"]
    shown = result["configs"][0]["installments"]
    assert [{key: item[key] for key in SCHEDULE[0]} for item in shown] == SCHEDULE
    log = AuditLog.objects.get(action="copy_fee_config")
    assert set(log.metadata["targets"]) == {str(target.id) for target in targets}


def test_overwrite_is_explicit_and_all_or_nothing(direction, school, source):
    free, taken = make_classroom(school, "CP2"), make_classroom(school, "CE1")
    put(direction, taken, total=50_000, items=SCHEDULE[:1])
    refused = copy(direction, source, [free, taken])
    assert (refused.status_code, refused.json()["code"]) == (409, "target_already_configured")
    assert "CE1" in refused.json()["detail"]
    assert FeeConfig.objects.count() == 2
    assert copy(direction, source, [free, taken], overwrite=True).json()["copied_count"] == 2
    taken.fee_config.refresh_from_db()
    assert taken.fee_config.total_amount == 150_000
    assert taken.fee_config.installments.count() == 3


def test_refused_copies(direction, school, other_school, source):
    empty = make_classroom(school, "CP2")
    assert "target_classrooms" in copy(direction, source, []).json()
    assert "target_classrooms" in copy(direction, source, [source]).json()
    assert "source_classroom" in copy(direction, empty, [source]).json()
    foreign = make_classroom(other_school)
    assert copy(direction, source, [empty, foreign]).status_code == 404
    assert copy(direction, foreign, [empty]).status_code == 404
    source.id = uuid.uuid4()
    assert copy(direction, source, [empty]).status_code == 404
    assert FeeConfig.objects.count() == 1


def test_copy_to_another_year_shifts_the_dates(direction, school, source):
    following = AcademicYearFactory(
        school=school, label="2027-2028", start_date="2027-09-01", end_date="2028-06-30"
    )
    target = make_classroom(school, "CP1", year=following)
    config = copy(direction, source, [target]).json()["configs"][0]
    dates = [item["due_date"] for item in config["installments"]]
    assert dates == ["2027-09-15", "2027-11-15", "2028-02-15"]


def test_shifted_date_outside_the_year_names_the_class(direction, school, source):
    short = AcademicYearFactory(
        school=school, label="2028-2029", start_date="2028-10-01", end_date="2029-06-30"
    )
    target = make_classroom(school, "CM2", year=short)
    response = copy(direction, source, [make_classroom(school, "CP2"), target])
    assert response.status_code == 400
    assert response.json()["target_classrooms"][0].startswith("CM2 : Tranche 1")
    assert FeeConfig.objects.count() == 1


def test_leap_day_becomes_february_28(direction, school, source):
    leap = AcademicYearFactory(
        school=school, label="2027-2028", start_date="2027-09-01", end_date="2028-06-30"
    )
    origin = make_classroom(school, "Bissextile", year=leap)
    items = [{"label": "Unique", "amount": 10, "due_date": "2028-02-29"}]
    assert put(direction, origin, total=10, items=items).status_code == 200
    config = copy(direction, origin, [make_classroom(school, "CP2")]).json()["configs"][0]
    assert config["installments"][0]["due_date"] == "2027-02-28"
