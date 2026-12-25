"""Calcul des moyennes : fonctions pures, sans accès à la base.

Toutes les règles de ce fichier sont **à valider par l'école**. Les moyennes
sont calculées à la lecture (NOTE-01) ; seul le bulletin les enregistre, figées à
la publication.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

MIN_GRADE = Decimal("0")
MAX_GRADE = Decimal("20")
AVERAGE_PRECISION = Decimal("0.01")


def round_average(value: Decimal) -> Decimal:
    """Deux décimales, 5 arrondi vers le haut (12,345 → 12,35)."""
    return value.quantize(AVERAGE_PRECISION, rounding=ROUND_HALF_UP)


def mean(values: Iterable[Decimal | None]) -> Decimal | None:
    """Moyenne simple des valeurs présentes ; `None` s'il n'y en a aucune."""
    present = [value for value in values if value is not None]
    if not present:
        return None
    return round_average(sum(present) / len(present))


def sequence_average(grades: Iterable[tuple[Decimal, int]]) -> Decimal | None:
    """Σ(note × coefficient) ÷ Σ(coefficients des matières notées).

    Une matière sans note ne compte pas : elle ne vaut pas zéro.
    """
    total, weight = Decimal(0), 0
    for value, coefficient in grades:
        total += value * coefficient
        weight += coefficient
    return round_average(total / weight) if weight else None


def trimester_average(first: Decimal | None, second: Decimal | None) -> Decimal | None:
    """Moyenne des deux séquences ; `None` tant qu'il en manque une."""
    if first is None or second is None:
        return None
    return mean([first, second])


def annual_average(sequence_averages: Iterable[Decimal | None]) -> Decimal | None:
    """Moyenne des séquences qui ont une moyenne, toutes de même poids."""
    return mean(sequence_averages)


def rank_averages(averages: dict) -> dict:
    """Rang de chaque clé, de la meilleure moyenne à la plus faible.

    Ex æquo au même rang, et le suivant saute d'autant : 1, 2, 2, 4. On compare
    les moyennes arrondies, celles qui s'affichent. Sans moyenne, pas de rang.
    """
    present = sorted((a for a in averages.values() if a is not None), reverse=True)
    first_place = {}
    for place, average in enumerate(present, start=1):
        first_place.setdefault(average, place)
    return {key: first_place.get(average) for key, average in averages.items()}


@dataclass(frozen=True)
class GradingPolicy:
    """Règles de notation choisies par l'école."""

    pass_threshold: Decimal
    grade_step: Decimal
    appreciation_bands: tuple[tuple[Decimal, str], ...]  # du plus haut au plus bas

    @classmethod
    def from_settings(cls, settings) -> GradingPolicy:
        bands = [(Decimal(str(b["min"])), b["label"]) for b in settings.appreciation_bands]
        return cls(
            pass_threshold=Decimal(settings.pass_threshold),
            grade_step=Decimal(settings.grade_step),
            appreciation_bands=tuple(sorted(bands, reverse=True)),
        )

    def follows_step(self, value: Decimal) -> bool:
        return value % self.grade_step == 0

    def pass_status(self, average: Decimal | None) -> str | None:
        if average is None:
            return None
        return "PASS" if average >= self.pass_threshold else "FAIL"

    def appreciation(self, average: Decimal | None) -> str | None:
        """Première ligne du barème, du plus haut au plus bas, atteinte par la moyenne."""
        if average is None:
            return None
        return next((label for low, label in self.appreciation_bands if average >= low), None)
