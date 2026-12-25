"""Filtres des demandes d'assistance."""

import django_filters

from apps.communications.models import SupportRequest


class SupportRequestFilter(django_filters.FilterSet):
    """Un identifiant inconnu ou d'une autre école donne une liste vide, sans
    distinguer les deux cas."""

    student = django_filters.UUIDFilter(field_name="student")
    parent = django_filters.UUIDFilter(field_name="parent")

    class Meta:
        model = SupportRequest
        fields = ["status"]
