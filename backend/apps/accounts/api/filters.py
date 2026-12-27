"""Filtres des comptes d'une école."""

import django_filters

from apps.accounts.models import User


class SchoolUserFilter(django_filters.FilterSet):
    role = django_filters.ChoiceFilter(
        choices=[c for c in User.Role.choices if c[0] != User.Role.SUPER_ADMIN],
        method="filter_role",
    )

    # État dans l'école de la requête : un parent peut rester actif dans une autre.
    is_active = django_filters.BooleanFilter(field_name="shown_is_active")

    class Meta:
        model = User
        fields = ["role", "is_active"]

    def filter_role(self, queryset, name, value):
        """Rôles donnés par cette école ; ceux donnés ailleurs ne la regardent pas."""
        return queryset.filter(shown_roles__contains=[value])
