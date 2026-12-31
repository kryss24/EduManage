"""Alerte aux parents à la fin d'un appel : une par enfant et par demi-journée.

Une correction renvoie un message seulement si elle change ce que le parent a lu.
"""

from __future__ import annotations

from collections import defaultdict

from django.utils import timezone

from apps.academics.api.services.context import school_zone
from apps.academics.api.services.enrollments import lock_school
from apps.academics.models import Student
from apps.alerts.queue import queue_alerts
from apps.attendance.models import Absence, Justification, Mark, RollCall
from apps.tenants.models import SchoolSettings
from apps.tenants.plans import limits_for
from apps.tenants.school_settings import get_school_settings

from .attendance_texts import Moment, alert_text
from .audience import parents_by_student
from .models import Notification

ALERTED = (Mark.ABSENT, Mark.LATE)


def half_day_event(day, *, afternoon: bool, student_id="") -> str:
    """Début commun des évènements d'un élève pour une demi-journée."""
    return f"attendance:{day}:{'PM' if afternoon else 'AM'}:{student_id}"


def _is_afternoon(roll_call: RollCall, settings: SchoolSettings) -> bool:
    return roll_call.start_time >= settings.afternoon_starts_at


def _marks(roll_call: RollCall, settings: SchoolSettings, student_ids) -> dict:
    """Élève → `(relevé, minutes)` de la demi-journée : l'absence l'emporte sur le retard."""
    side = "gte" if _is_afternoon(roll_call, settings) else "lt"
    rows = Absence.objects.filter(
        student__in=student_ids,
        roll_call__date=roll_call.date,
        **{f"roll_call__start_time__{side}": settings.afternoon_starts_at},
    )
    marks = {student_id: (Mark.PRESENT.value, 0) for student_id in student_ids}
    for row in rows.order_by("roll_call__start_time"):
        if marks[row.student_id][0] != Mark.ABSENT:
            marks[row.student_id] = (row.status, row.late_minutes)
    return marks


def _already_sent(roll_call: RollCall, afternoon: bool) -> dict:
    """Élève → relevés déjà annoncés pour cette demi-journée, dans l'ordre."""
    prefix = half_day_event(roll_call.date, afternoon=afternoon)
    events = Notification.objects.filter(
        school=roll_call.school_id, event__startswith=prefix
    ).values_list("student_id", "event")
    found = defaultdict(set)
    for student_id, event in events:
        number, status = event.rsplit(":", 2)[1:]
        found[student_id].add((int(number), status))
    return {
        student_id: [status for _, status in sorted(sent)] for student_id, sent in found.items()
    }


def _with_reason(day, student_ids) -> set:
    """Élèves dont un motif, accepté ou en attente, couvre déjà ce jour."""
    known = Justification.objects.filter(
        student__in=student_ids, start_date__lte=day, end_date__gte=day
    ).exclude(status=Justification.Status.REFUSED)
    return set(known.values_list("student_id", flat=True))


def _link(student_id, day, *, ask_reason: bool) -> str:
    """`reason` : le jour pour lequel le parent peut envoyer un motif."""
    link = f"/parent/attendance?child={student_id}"
    return f"{link}&reason={day}" if ask_reason else link


def _to_send(roll_call, settings, student_ids, *, corrected: bool) -> dict:
    """Élève → `(relevé, minutes, numéro du message)`."""
    sent = _already_sent(roll_call, _is_afternoon(roll_call, settings))
    chosen = {}
    for student_id, (status, minutes) in _marks(roll_call, settings, student_ids).items():
        before = sent.get(student_id, [])
        news = before[-1:] != [status] if before else status in ALERTED
        if news and (corrected or not before):
            chosen[student_id] = (status, minutes, len(before) + 1)
    return chosen


def _notifications(roll_call: RollCall, settings, chosen: dict, *, corrected: bool) -> list:
    """Couples `(notification, texte du téléphone)`."""
    school, day = roll_call.school, roll_call.date
    zone, afternoon = school_zone(school), _is_afternoon(roll_call, settings)
    moment = Moment(day, afternoon, day == timezone.now().astimezone(zone).date())
    closed_at = (roll_call.noted_at or roll_call.created_at).astimezone(zone)
    students = Student.objects.in_bulk(chosen)
    parents, known = parents_by_student(school, chosen), _with_reason(day, chosen)
    rows = []
    for student_id, (status, minutes, number) in chosen.items():
        ask = status == Mark.ABSENT and student_id not in known
        text = alert_text(
            students[student_id],
            status,
            minutes,
            moment,
            closed_at,
            corrected=corrected,
            ask_reason=ask,
        )
        event = half_day_event(day, afternoon=afternoon, student_id=student_id)
        for user_id in parents[student_id]:
            row = Notification(
                school=school,
                user_id=user_id,
                category=Notification.Category.ATTENDANCE,
                title=text.title,
                message=text.message,
                link=_link(student_id, day, ask_reason=ask),
                student_id=student_id,
                event=f"{event}:{number}:{status}",
            )
            rows.append((row, text.phone))
    return rows


def alert_parents(roll_call: RollCall, student_ids=None) -> None:
    """`student_ids` : élèves dont une correction a changé le relevé."""
    school, corrected = roll_call.school, student_ids is not None
    settings = get_school_settings(school)
    if not (limits_for(school).parent_messages and settings.absence_alerts):
        return
    lock_school(school)  # deux corrections simultanées s'attendent
    if student_ids is None:
        student_ids = list(roll_call.absences.values_list("student_id", flat=True))
    chosen = _to_send(roll_call, settings, student_ids, corrected=corrected)
    rows = _notifications(roll_call, settings, chosen, corrected=corrected) if chosen else []
    Notification.objects.bulk_create([row for row, _phone in rows], batch_size=500)
    # Un appel d'un jour passé ne fait pas sonner le téléphone.
    if roll_call.date == timezone.now().astimezone(school_zone(school)).date():
        queue_alerts(rows)
