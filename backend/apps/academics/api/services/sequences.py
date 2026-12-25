"""Séquences : génération et suppression."""

from __future__ import annotations

import datetime

from django.db import transaction
from rest_framework import serializers

from apps.academics.models import AcademicYear, Sequence
from apps.core.audit import record_audit

from .errors import AcademicConflictError, check_year_not_archived


def _period_error(number: int, message: str) -> serializers.ValidationError:
    return serializers.ValidationError({"detail": message, "sequence_number": number})


def _to_date(value) -> datetime.date:
    return datetime.date.fromisoformat(str(value)) if isinstance(value, str) else value


def _parse_period(number: int, period) -> tuple[datetime.date, datetime.date]:
    """Dates de la plage `number`, ou 400 désignant la séquence en cause."""
    if not isinstance(period, dict):
        raise _period_error(number, f"Plage invalide pour la séquence {number}.")
    if not period.get("start_date") or not period.get("end_date"):
        raise _period_error(
            number,
            f"Les dates de début et de fin sont obligatoires pour la séquence {number}.",
        )
    try:
        return _to_date(period["start_date"]), _to_date(period["end_date"])
    except (ValueError, TypeError):
        raise _period_error(
            number, f"Format de date invalide (AAAA-MM-JJ attendu) pour la séquence {number}."
        ) from None


def _validated_periods(year: AcademicYear, periods: list[dict]) -> list[tuple]:
    """Plages valides, comprises dans l'année et dans l'ordre chronologique."""
    if not isinstance(periods, list) or len(periods) != 6:
        raise serializers.ValidationError(
            {"detail": "Exactement 6 plages de dates doivent être fournies."}
        )
    validated = []
    for number, period in enumerate(periods, start=1):
        start_date, end_date = _parse_period(number, period)
        if end_date <= start_date:
            raise _period_error(
                number,
                "La date de fin doit être postérieure à la date de début "
                f"pour la séquence {number}.",
            )
        if start_date < year.start_date or end_date > year.end_date:
            raise _period_error(
                number,
                f"La séquence {number} doit être comprise dans les limites de l'année scolaire.",
            )
        if validated and start_date <= validated[-1][1]:
            raise _period_error(
                number,
                f"La séquence {number} doit commencer après la fin de la séquence {number - 1}.",
            )
        validated.append((start_date, end_date))
    return validated


def generate_sequences_for_year(
    year: AcademicYear, periods: list[dict], request=None
) -> list[Sequence]:
    """Génère les 6 séquences d'une année scolaire en une transaction atomique.

    `periods` doit contenir exactement 6 dictionnaires {'start_date': date, 'end_date': date}.
    Refusée (409) si l'année est archivée ou possède déjà des séquences.
    400 avec le numéro de la séquence en cause si une plage est invalide.
    """
    check_year_not_archived(year)
    if year.sequences.exists():
        raise AcademicConflictError("Cette année scolaire possède déjà des séquences.")
    validated = _validated_periods(year, periods)

    with transaction.atomic():
        # `save()` applique `full_clean()` (voir `TenantModel`).
        sequences = [
            Sequence.objects.create(
                school=year.school,
                academic_year=year,
                number=number,
                start_date=start_date,
                end_date=end_date,
            )
            for number, (start_date, end_date) in enumerate(validated, start=1)
        ]
        record_audit(
            request,
            action="generate_sequences",
            entity_type="AcademicYear",
            entity_id=year.id,
            metadata={"count": len(sequences)},
            school=year.school,
        )
        return sequences


def delete_sequence(sequence: Sequence, request=None) -> None:
    """Supprime une séquence si aucune note n'y est rattachée."""
    check_year_not_archived(sequence.academic_year)

    if sequence.grades.exists():
        raise AcademicConflictError(
            "Impossible de supprimer cette séquence car des notes y sont associées."
        )

    seq_id = str(sequence.id)
    number = sequence.number
    school = sequence.school

    sequence.delete()

    record_audit(
        request,
        action="delete_sequence",
        entity_type="Sequence",
        entity_id=seq_id,
        metadata={"number": number},
        school=school,
    )
