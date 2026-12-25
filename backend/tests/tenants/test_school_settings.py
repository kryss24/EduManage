"""Modèle des réglages : la base refuse elle aussi les valeurs interdites."""

from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import ProtectedError

from apps.tenants.models import SchoolSettings
from apps.tenants.school_settings import get_school_settings

pytestmark = pytest.mark.django_db


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("default_class_capacity", 0),
        ("pass_threshold", Decimal("20.01")),
        ("pass_threshold", Decimal("-1")),
        ("grade_step", Decimal("0.1")),
        ("appreciation_bands", []),
        ("appreciation_bands", [{"min": 10, "label": "Bien"}]),
        ("accepted_payment_methods", []),
        ("accepted_payment_methods", ["BITCOIN"]),
        ("overdue_grace_days", 61),
    ],
)
def test_forbidden_values_are_refused_by_model_and_database(school, field, value):
    with pytest.raises(ValidationError) as error:
        SchoolSettings.objects.create(school=school, **{field: value})
    assert field in error.value.message_dict

    SchoolSettings.objects.create(school=school)
    with pytest.raises(IntegrityError), transaction.atomic():
        SchoolSettings.objects.filter(school=school).update(**{field: value})  # sans `clean()`


def test_one_row_per_school(school):
    SchoolSettings.objects.create(school=school)
    with pytest.raises(ValidationError):
        SchoolSettings.objects.create(school=school)


def test_school_with_settings_is_protected(school):
    settings = SchoolSettings.objects.create(school=school)
    assert str(settings) == f"Réglages – {school}"
    with pytest.raises(ProtectedError):
        school.delete()


def test_defaults_are_not_shared_between_schools(school, other_school):
    get_school_settings(school).appreciation_bands.clear()
    get_school_settings(school).accepted_payment_methods.clear()
    settings = get_school_settings(other_school)
    assert len(settings.appreciation_bands) == 6
    assert len(settings.accepted_payment_methods) == 4


def test_saved_settings_are_returned(school):
    SchoolSettings.objects.create(school=school, overdue_grace_days=5)
    assert get_school_settings(school).overdue_grace_days == 5


def test_not_a_number_is_refused_in_the_bands(school):
    bands = [{"min": 0, "label": "Vu"}, {"min": float("nan"), "label": "Bien"}]
    with pytest.raises(ValidationError):
        SchoolSettings(school=school, appreciation_bands=bands).full_clean()
