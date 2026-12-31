"""Phrases du constat ouvert : ce qui a été noté, quand et par qui."""

from __future__ import annotations

from datetime import datetime

from apps.academics.api.services.context import school_zone
from apps.academics.models.people import Gender
from apps.attendance.models import RollCall
from apps.badges.models import CardReading
from apps.communications.attendance_alerts import half_day_event
from apps.communications.models import Notification
from apps.tenants.school_settings import get_school_settings

from .models import Finding, FindingKind

Kind = FindingKind


def _hour(finding: Finding, moment: datetime) -> str:
    return f"{moment.astimezone(school_zone(finding.school)):%H:%M}"


def _missing_check_in(finding: Finding) -> list[str]:
    return [f"Arrivée attendue à {finding.time:%H:%M}. Rien n'est noté."]


def _missing_roll_call(finding: Finding) -> list[str]:
    return [f"Cours commencé à {finding.time:%H:%M}. L'appel n'a pas été terminé."]


def _wrong_room(finding: Finding) -> list[str]:
    row = finding.check_in
    return [
        f"{row.scanned_room} scannée à {row.arrived_at:%H:%M}.",
        f"Salle prévue : {row.expected_room}.",
    ]


def _phone_clock(finding: Finding) -> list[str]:
    if finding.check_in:
        lines = [f"Arrivée notée à {finding.check_in.arrived_at:%H:%M}, sans réseau."]
        received = finding.check_in.created_at
    else:
        call = finding.roll_call
        lines = [
            f"Appel de {call.start_time:%H:%M} fait sans réseau par {call.done_by.get_full_name()}."
        ]
        received = call.created_at
    local = received.astimezone(school_zone(finding.school))
    return [*lines, f"Reçu par l'école le {local:%d/%m/%Y} à {local:%H:%M}."]


def _parents_told(finding: Finding) -> list[str]:
    limit = get_school_settings(finding.school).afternoon_starts_at
    event = half_day_event(
        finding.day, afternoon=finding.time >= limit, student_id=finding.student_id
    )
    sent = Notification.objects.filter(school=finding.school, event__startswith=event)
    first = sent.order_by("created_at").first()
    return [f"Parents prévenus à {_hour(finding, first.created_at)}."] if first else []


def _left_during_day(finding: Finding) -> list[str]:
    call, student = finding.roll_call, finding.student
    e = "e" if student.gender == Gender.FEMALE else ""
    earlier = RollCall.objects.filter(
        classroom=call.classroom_id, date=call.date, start_time__lt=call.start_time
    )
    before = earlier.select_related("done_by").order_by("-start_time").first()
    lines = []
    if before:
        card = CardReading.objects.filter(
            roll_call=before, student=student, read_at__isnull=False
        ).first()
        if card:
            lines.append(f"Carte scannée à {_hour(finding, card.read_at)}.")
        else:
            by = before.done_by.get_full_name()
            lines.append(f"Noté{e} présent{e} à {before.start_time:%H:%M} par {by}.")
    lines.append(f"Noté{e} absent{e} à {call.start_time:%H:%M} par {call.done_by.get_full_name()}.")
    return [" ".join(lines), *_parents_told(finding)]


def _repeated_absences(finding: Finding) -> list[str]:
    return ["Total de la séquence en cours, sans les absences déjà justifiées."]


_LINES = {
    Kind.MISSING_CHECK_IN: _missing_check_in,
    Kind.MISSING_ROLL_CALL: _missing_roll_call,
    Kind.WRONG_ROOM: _wrong_room,
    Kind.PHONE_CLOCK: _phone_clock,
    Kind.LEFT_DURING_DAY: _left_during_day,
    Kind.REPEATED_ABSENCES: _repeated_absences,
}


def lines_of(finding: Finding) -> list[str]:
    return _LINES[finding.kind](finding)
