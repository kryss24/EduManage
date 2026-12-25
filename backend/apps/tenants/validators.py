"""Règles de validation des réglages d'une école, communes au modèle et à l'API."""

from decimal import Decimal, InvalidOperation

from django.core.exceptions import ValidationError

MAX_GRADE = 20
MAX_BANDS = 10
MAX_BAND_LABEL_LENGTH = 40


def _is_band_minimum(value) -> bool:
    """Nombre de 0 à 20 ayant au plus deux décimales (un booléen n'en est pas un)."""
    if isinstance(value, bool) or not isinstance(value, int | float):
        return False
    try:
        number = Decimal(str(value))
        return 0 <= number <= MAX_GRADE and number == round(number, 2)
    except InvalidOperation:  # NaN
        return False


def _is_band_label(value) -> bool:
    return isinstance(value, str) and 0 < len(value.strip()) <= MAX_BAND_LABEL_LENGTH


def validate_appreciation_bands(bands) -> None:
    """Barème : `[{"min": 16, "label": "Excellent"}, ...]`, avec une ligne à 0.

    La ligne à 0 garantit que toute moyenne a une appréciation.
    """
    if not isinstance(bands, list) or not all(isinstance(band, dict) for band in bands):
        raise ValidationError("Le barème doit être une liste de lignes « min » et « label ».")
    if len(bands) > MAX_BANDS:
        raise ValidationError(f"Le barème compte {MAX_BANDS} lignes au maximum.")
    if not all(_is_band_minimum(band.get("min")) for band in bands):
        raise ValidationError(
            f"Chaque note minimale est un nombre de 0 à {MAX_GRADE}, à deux décimales au plus."
        )
    if not all(_is_band_label(band.get("label")) for band in bands):
        raise ValidationError(
            f"Chaque appréciation est un texte de 1 à {MAX_BAND_LABEL_LENGTH} caractères."
        )
    minimums = [band["min"] for band in bands]
    if len(set(minimums)) != len(minimums):
        raise ValidationError("Deux lignes du barème ont la même note minimale.")
    if 0 not in minimums:
        raise ValidationError("Le barème doit contenir une ligne à partir de 0.")
