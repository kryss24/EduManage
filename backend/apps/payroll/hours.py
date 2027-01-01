"""Relevé des heures des vacataires : chaque cours passé, puis son état du moment."""

from __future__ import annotations

from datetime import date

from django.db.models import Q

from apps.academics.models import Teacher
from apps.academics.models.teaching import ContractType
from apps.scheduling.models import TimetableChange

from .lessons import (
    Evidence,
    Payroll,
    lessons_between,
    minutes_between,
    teacher_of,
    was_planned,
)
from .models import Cause, HourStatus, TeachingHour

Kind = TimetableChange.Kind


def hour_of(payroll: Payroll, lesson) -> TeachingHour:
    entry, period = lesson.entry, lesson.period
    return TeachingHour(
        school=payroll.school,
        teacher=teacher_of(lesson),
        entry=entry,
        classroom=entry.classroom,
        date=lesson.date,
        start_time=period.start_time,
        end_time=period.end_time,
        minutes=minutes_between(period.start_time, period.end_time),
        subject_name=entry.subject.name,
        classroom_name=entry.classroom.name,
        room_name=lesson.room.name if lesson.room else "",
        status=HourStatus.PENDING,
    )


def _judge(hour: TeachingHour, evidence: Evidence) -> bool:
    """Met à jour l'état d'une heure que personne n'a décidée. Vrai s'il a changé."""
    limit = evidence.payroll.settings.uncounted_after_minutes
    cause = evidence.arrival_problem(hour.teacher_id, hour, limit)
    if not cause and evidence.roll_call(hour) is None:
        cause = Cause.NO_ROLL_CALL
    status = HourStatus.NOT_COUNTED if cause else HourStatus.PENDING
    changed = (hour.status, hour.cause) != (status, cause)
    hour.status, hour.cause = status, cause
    return changed


def _withdrawn(hours: list[TeachingHour]) -> list:
    """Cours annulés, déplacés ou confiés à un autre après avoir été relevés."""
    changes = {
        (change.entry_id, change.date): change
        for change in TimetableChange.objects.filter(
            entry__in={hour.entry_id for hour in hours if hour.entry_id}
        )
    }
    gone = []
    for hour in hours:
        change = changes.get((hour.entry_id, hour.date))
        if change and not (
            change.kind == Kind.REPLACED and change.substitute_id == hour.teacher_id
        ):
            gone.append(hour.pk)
    return gone


def record_hours(payroll: Payroll, first: date, last: date, teacher: Teacher | None = None) -> None:
    """Relève les cours terminés de la période, puis revoit ceux qui attendent une décision.

    Peut être relancé sans risque. Une heure décidée ou déjà payée n'est jamais touchée.
    """
    if not payroll.is_active:
        return
    last = min(last, payroll.now.date())
    hourly = Teacher.objects.filter(school=payroll.school, contract_type=ContractType.HOURLY)
    if teacher is not None:
        hourly = hourly.filter(pk=teacher.pk)
    teachers = set(hourly.values_list("pk", flat=True))
    if not teachers:
        return
    evidence = Evidence(payroll, first, last)
    rows = TeachingHour.objects.filter(teacher__in=teachers, date__range=(first, last))
    known = set(rows.values_list("teacher", "date", "start_time"))
    new = [
        hour_of(payroll, lesson)
        for lesson in lessons_between(payroll, first, last, teacher)
        if teacher_of(lesson).pk in teachers
        and payroll.is_over(lesson)
        and was_planned(payroll, lesson)
        and evidence.is_school_day(lesson.date)
        and (teacher_of(lesson).pk, lesson.date, lesson.period.start_time) not in known
    ]
    for hour in new:
        _judge(hour, evidence)
    # Deux lectures simultanées relèvent les mêmes cours : la première suffit.
    TeachingHour.objects.bulk_create(new, ignore_conflicts=True)
    waiting = list(rows.filter(decided_at__isnull=True, salary__isnull=True))
    gone = _withdrawn(waiting)
    rows.filter(pk__in=gone, decided_at__isnull=True, salary__isnull=True).delete()
    for hour in waiting:
        if hour.pk not in gone and _judge(hour, evidence):
            rows.filter(pk=hour.pk, decided_at__isnull=True, salary__isnull=True).update(
                status=hour.status, cause=hour.cause
            )


def record_month(payroll: Payroll, teacher: Teacher | None = None) -> None:
    record_hours(payroll, payroll.month, payroll.last_day, teacher)


def month_hours(payroll: Payroll):
    return TeachingHour.objects.filter(
        school=payroll.school, date__range=(payroll.month, payroll.last_day)
    )


def hourly_teachers(payroll: Payroll):
    """Vacataires actifs, et ceux qui ont des heures ce mois-là."""
    return (
        Teacher.objects.filter(school=payroll.school)
        .filter(
            Q(contract_type=ContractType.HOURLY, is_active=True)
            | Q(pk__in=month_hours(payroll).values("teacher"))
        )
        .order_by("last_name", "first_name", "pk")
    )
