"""Filtres des notes enregistrées et des bulletins."""

import django_filters

from apps.grades.models import Grade, ReportCard


class GradeFilter(django_filters.FilterSet):
    """Un identifiant inconnu ou d'une autre école donne une liste vide."""

    classroom = django_filters.UUIDFilter(field_name="subject__classroom")
    subject = django_filters.UUIDFilter(field_name="subject")
    sequence = django_filters.UUIDFilter(field_name="sequence")
    student = django_filters.UUIDFilter(field_name="student")

    class Meta:
        model = Grade
        fields = []


class ReportCardFilter(django_filters.FilterSet):
    academic_year = django_filters.UUIDFilter(field_name="sequence__academic_year")
    classroom = django_filters.UUIDFilter(field_name="classroom")
    sequence = django_filters.UUIDFilter(field_name="sequence")
    student = django_filters.UUIDFilter(field_name="student")

    class Meta:
        model = ReportCard
        fields = []
