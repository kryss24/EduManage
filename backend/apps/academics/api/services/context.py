"""Contexte scolaire courant de l'école."""

from __future__ import annotations

import zoneinfo
from datetime import date, datetime, time

from django.utils import timezone

from apps.academics.models import AcademicYear, Level
from apps.tenants.models import School


def school_zone(school: School) -> zoneinfo.ZoneInfo:
    try:
        return zoneinfo.ZoneInfo(school.timezone or "Africa/Douala")
    except Exception:
        return zoneinfo.ZoneInfo("Africa/Douala")


def school_today(school: School) -> date:
    """Date du jour dans le fuseau horaire de l'école."""
    return timezone.now().astimezone(school_zone(school)).date()


def school_midnight(school: School, day: date) -> datetime:
    """Début du jour à l'heure de l'école, pour borner une recherche."""
    return datetime.combine(day, time.min, tzinfo=school_zone(school))


def get_academic_context(school: School) -> dict:
    """Retourne l'état synthétique du calendrier et de la structure pour une école.

    `current_sequence` est la séquence de l'année active dont les dates englobent
    la date courante dans le fuseau horaire de l'école (`school.timezone`).
    """
    active_year = AcademicYear.objects.filter(school=school, is_active=True).first()

    sequences = []
    current_sequence = None

    if active_year:
        sequences = list(active_year.sequences.all().order_by("number"))

        today = school_today(school)

        for seq in sequences:
            if seq.start_date <= today <= seq.end_date:
                current_sequence = seq
                break

    levels = list(Level.objects.filter(school=school).order_by("order", "name"))

    return {
        "active_year": active_year,
        "sequences": sequences,
        "current_sequence": current_sequence,
        "levels": levels,
    }
