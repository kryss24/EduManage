"""Inscriptions qu'un parent peut voir."""

from django.db.models import Exists, OuterRef
from django.utils import timezone

from apps.academics.models import AcademicYear, Enrollment


def parent_enrollments():
    """Sans l'année à venir : elle reste cachée aux parents jusqu'à son activation."""
    after_active = AcademicYear.objects.filter(
        school=OuterRef("school"),
        is_active=True,
        start_date__lt=OuterRef("academic_year__start_date"),
    )
    return Enrollment.objects.exclude(
        academic_year__is_active=False, academic_year__start_date__gt=timezone.localdate()
    ).exclude(Exists(after_active))
