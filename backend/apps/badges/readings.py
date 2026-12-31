"""Cartes lues pendant un appel."""

from __future__ import annotations

import uuid

from apps.academics.models import StudentPhoto
from apps.attendance.models import Mark, RollCall
from apps.tenants.plans import limits_for

from .cards import card_codes
from .models import CardReading, PupilCard


def _token(code: str) -> uuid.UUID | None:
    try:
        return uuid.UUID(code)
    except ValueError:
        return None


def save_readings(roll_call: RollCall, pupils: dict, marks: dict, data: dict) -> int:
    """Garde qui est passé avec sa carte, et qui était là sans elle.

    Une carte inconnue ou déjà remplacée ne bloque jamais l'appel : l'enseignant a vu
    l'élève, qui compte alors comme venu sans carte. Rend le nombre de cartes lues.
    """
    if not limits_for(roll_call.school).pupil_badges:
        return 0
    year = roll_call.classroom.academic_year_id
    cards = {
        card.token: card
        for card in PupilCard.objects.filter(academic_year=year, student__in=pupils)
    }
    found = dict.fromkeys((pk for pk in data["without_card"] if pk in pupils), (None, None))
    for scan in data["scans"]:
        if (card := cards.get(_token(scan["code"]))) is None:
            continue
        refused = card.replaced_at is not None and scan["at"] >= card.replaced_at
        found[card.student_id] = (None, None) if refused else (card, scan["at"])
    absent = {student.pk for student, mark in marks.items() if mark["status"] == Mark.ABSENT}
    rows = [
        CardReading(
            school=roll_call.school, roll_call=roll_call, student_id=pk, card=card, read_at=read_at
        )
        for pk, (card, read_at) in found.items()
        if pk not in absent
    ]
    CardReading.objects.bulk_create(rows)
    return sum(row.card is not None for row in rows)


def photo_urls(student_ids) -> dict:
    """Mêmes adresses que la liste des élèves, sans charger les images."""
    photos = StudentPhoto.objects.filter(student__in=student_ids).values_list("student", "sha256")
    return {pk: f"/api/students/{pk}/photo/?v={sha256[:12]}" for pk, sha256 in photos}


def with_cards(rows: list[dict], classroom, roll_call: RollCall | None) -> list[dict]:
    """Complète chaque élève : sa photo, sa carte à lire, ou ce qui a été lu."""
    ids = [row["id"] for row in rows]
    photos = photo_urls(ids)
    codes = {} if roll_call else card_codes(classroom, ids)
    readings = {row.student_id: row for row in roll_call.readings.all()} if roll_call else {}
    return [
        {
            **row,
            "photo_url": photos.get(row["id"]),
            "card_code": codes.get(row["id"]),
            "read_at": readings[row["id"]].read_at if row["id"] in readings else None,
            "without_card": row["id"] in readings and readings[row["id"]].read_at is None,
        }
        for row in rows
    ]
