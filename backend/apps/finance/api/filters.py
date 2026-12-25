"""Filtres des pensions."""

import django_filters

from apps.finance.models import FeeConfig


class FeeConfigFilter(django_filters.FilterSet):
    """Un identifiant inconnu ou d'une autre école donne une liste vide."""

    academic_year = django_filters.UUIDFilter(field_name="academic_year")
    classroom = django_filters.UUIDFilter(field_name="classroom")

    class Meta:
        model = FeeConfig
        fields = []
