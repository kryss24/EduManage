"""Règles figées des séquences publiées, pour les lectures qui partent des notes.

Une note publiée ne change plus ; il suffit donc de lui rendre le coefficient,
le nom de matière et la note de passage de son bulletin.
"""

from django.db.models import F, OuterRef, Subquery
from django.db.models.functions import Coalesce

from apps.grades.models import ReportCard, ReportCardLine


def with_frozen_rules(grades):
    """Ajoute `coefficient` et `subject_name`, du bulletin si la note est publiée."""
    line = ReportCardLine.objects.filter(
        report_card__student=OuterRef("student"),
        report_card__sequence=OuterRef("sequence"),
        subject=OuterRef("subject"),
    )
    return grades.annotate(
        coefficient=Coalesce(Subquery(line.values("coefficient")[:1]), F("subject__coefficient")),
        subject_name=Coalesce(Subquery(line.values("subject_name")[:1]), F("subject__name")),
    )


def with_pass_threshold(grades, current):
    """Ajoute `pass_threshold` : celle du bulletin, sinon la valeur actuelle."""
    card = ReportCard.objects.filter(student=OuterRef("student"), sequence=OuterRef("sequence"))
    return grades.annotate(
        pass_threshold=Coalesce(Subquery(card.values("pass_threshold")[:1]), current)
    )
