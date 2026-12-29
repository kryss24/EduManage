"""La photo d'un élève est-elle permise ? Un seul parent qui refuse suffit."""

from __future__ import annotations

from collections.abc import Iterable

from django.db.models import Exists, OuterRef

from apps.academics.models import Student, StudentPhoto

from .models import PhotoConsent


def latest_choices(student_ids: Iterable, user):
    """Dernière réponse de ce parent pour chacun de ces élèves."""
    return (
        PhotoConsent.objects.filter(student__in=student_ids, user=user)
        .order_by("student", "-created_at", "-id")
        .distinct("student")
    )


def photo_refused(**answered_by) -> Exists:
    """Condition sur un élève : un parent encore rattaché refuse, sans avoir changé d'avis."""
    later = PhotoConsent.objects.filter(
        student=OuterRef("student"), user=OuterRef("user"), created_at__gt=OuterRef("created_at")
    )
    return Exists(
        PhotoConsent.objects.filter(
            ~Exists(later),
            student=OuterRef("pk"),
            choice=PhotoConsent.Choice.REFUSED,
            user__guardian_profiles__student_guardians__student=OuterRef("pk"),
            **answered_by,
        )
    )


def is_photo_refused(student: Student) -> bool:
    return Student.objects.filter(photo_refused(), pk=student.pk).exists()


def printable_photos(student_ids: Iterable) -> dict:
    """`{élève: image}` à imprimer sur un bulletin ou une carte, jamais malgré un refus."""
    allowed = Student.objects.filter(~photo_refused(), pk__in=student_ids)
    photos = StudentPhoto.objects.filter(student__in=allowed).values_list("student", "data")
    return {student: bytes(data) for student, data in photos}
