"""Filtres des notes enregistrées."""

import django_filters

from apps.grades.models import Grade


class GradeFilter(django_filters.FilterSet):
    """Un identifiant inconnu ou d'une autre école donne une liste vide."""

    classroom = django_filters.UUIDFilter(field_name="subject__classroom")
    subject = django_filters.UUIDFilter(field_name="subject")
    sequence = django_filters.UUIDFilter(field_name="sequence")
    student = django_filters.UUIDFilter(field_name="student")

    class Meta:
        model = Grade
        fields = []
