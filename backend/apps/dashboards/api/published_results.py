"""Moyennes d'une année, lues dans les bulletins : jamais une saisie en cours.

Chaque moyenne de groupe est la moyenne simple des bulletins du groupe : un
bulletin est la moyenne pondérée d'un élève pour une séquence.
"""

from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
from decimal import Decimal

from django.db.models import Avg, Count, Sum

from apps.academics.models import AcademicYear
from apps.grades.calculations import round_average
from apps.grades.models import ReportCard

AVERAGE_BOUNDS = [0, 10, 12, 14, 16, 20]


@dataclass(frozen=True)
class ClassResult:
    """Bulletins d'une classe pour une séquence : leur somme et leur nombre."""

    classroom_id: object
    sequence_id: object
    total: Decimal
    count: int


def class_results(year: AcademicYear) -> list[ClassResult]:
    rows = (
        ReportCard.objects.filter(classroom__academic_year=year)
        .order_by()
        .values_list("classroom_id", "sequence_id")
        .annotate(Sum("average"), Count("id"))
    )
    return [ClassResult(*row) for row in rows]


def pooled_average(results: list[ClassResult]) -> Decimal | None:
    """Tous les bulletins ont le même poids, quelle que soit leur classe."""
    count = sum(result.count for result in results)
    return round_average(sum(result.total for result in results) / count) if count else None


def average_distribution(year: AcademicYear) -> list[dict]:
    """Élèves par tranche de moyenne annuelle ; vide si rien n'est publié."""
    averages = (
        ReportCard.objects.filter(classroom__academic_year=year)
        .order_by()
        .values("student")
        .annotate(annual=Avg("average"))
        .values_list("annual", flat=True)
    )
    floors = AVERAGE_BOUNDS[:-1]
    # On classe la moyenne arrondie, celle qui s'affiche ; 20 va dans la dernière tranche.
    counts = Counter(
        max(floor for floor in floors if floor <= round_average(average)) for average in averages
    )
    if not counts:
        return []
    return [
        {"min": low, "max": high, "students_count": counts[low]}
        for low, high in zip(floors, AVERAGE_BOUNDS[1:], strict=True)
    ]
