"""Filtres pour les ressources du calendrier et des classes."""

import django_filters

from apps.academics.models import AcademicYear, Classroom, Level, Sequence


class AcademicYearFilter(django_filters.FilterSet):
    """Filtres pour les années scolaires."""

    class Meta:
        model = AcademicYear
        fields = ["is_active", "is_archived"]


class SequenceFilter(django_filters.FilterSet):
    """Filtres pour les séquences."""

    class Meta:
        model = Sequence
        fields = ["academic_year", "number"]


class LevelFilter(django_filters.FilterSet):
    """Filtres pour les niveaux."""

    class Meta:
        model = Level
        fields = []


class ClassroomFilter(django_filters.FilterSet):
    """Filtres pour les classes."""

    class Meta:
        model = Classroom
        fields = ["academic_year", "level"]
