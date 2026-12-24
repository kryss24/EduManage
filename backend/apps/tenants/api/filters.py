"""Filtres des écoles."""

import django_filters

from apps.tenants.models import School


class SchoolFilter(django_filters.FilterSet):
    class Meta:
        model = School
        fields = ["is_active", "plan"]
