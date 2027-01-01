"""Cours d'un mois et ce que disent le pointage et l'appel sur chacun."""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date, datetime, timedelta

from django.utils import timezone

from apps.academics.api.services.context import school_zone
from apps.academics.models import Teacher
from apps.academics.models.teaching import ContractType
from apps.attendance.models import RollCall
from apps.checkins.models import Arrival, CheckIn
from apps.finance.months import add_months
from apps.scheduling.weeks import (
    CANCELLED,
    MOVED_AWAY,
    Lesson,
    active_year,
    lessons_of_week,
    monday_of,
)
from apps.tenants.models import School, SchoolSettings
from apps.tenants.plans import check_in_active, limits_for
from apps.tenants.school_settings import get_school_settings

from .models import Cause


@dataclass(frozen=True)
class Payroll:
    """Un mois d'une école, à son heure locale."""

    school: School
    settings: SchoolSettings
    month: date
    now: datetime

    @property
    def last_day(self) -> date:
        return add_months(self.month, 1) - timedelta(days=1)

    @property
    def is_active(self) -> bool:
        """Offre comprise, pointage en route ce mois-là : les heures peuvent être suivies."""
        since = self.settings.check_in_since
        return (
            limits_for(self.school).hourly_pay
            and check_in_active(self.school, self.settings)
            and since is not None
            and since <= self.last_day
        )

    def pays_hours_of(self, teacher: Teacher) -> bool:
        return self.is_active and teacher.contract_type == ContractType.HOURLY

    def is_over(self, lesson: Lesson) -> bool:
        return datetime.combine(lesson.date, lesson.period.end_time) <= self.now


def payroll_of(school: School, month: date) -> Payroll:
    now = timezone.now().astimezone(school_zone(school)).replace(tzinfo=None)
    return Payroll(school, get_school_settings(school), month, now)


def teacher_of(lesson: Lesson) -> Teacher:
    return lesson.substitute or lesson.entry.teacher


def lessons_between(payroll: Payroll, first: date, last: date, teacher=None) -> list[Lesson]:
    """Cours à donner entre deux dates, sans les annulés ni les places quittées."""
    year, monday, lessons = active_year(payroll.school), monday_of(first), []
    while monday <= last:
        lessons += lessons_of_week(year, monday, teacher=teacher)
        monday += timedelta(days=7)
    return [
        lesson
        for lesson in lessons
        if first <= lesson.date <= last
        and lesson.status not in (CANCELLED, MOVED_AWAY)
        and (teacher is None or teacher_of(lesson) == teacher)
    ]


def was_planned(payroll: Payroll, lesson: Lesson) -> bool:
    """Faux si l'emploi du temps a été changé après ce jour : il n'était pas le même."""
    changed = lesson.entry.updated_at.astimezone(school_zone(payroll.school)).date()
    return changed <= lesson.date


class Evidence:
    """Arrivées et appels d'une période, lus une seule fois."""

    def __init__(self, payroll: Payroll, first: date, last: date):
        self.payroll = payroll
        period = {"school": payroll.school, "date__range": (first, last)}
        self._check_ins = defaultdict(list)
        for row in CheckIn.objects.filter(**period):
            self._check_ins[row.teacher_id, row.date].append(row)
        self._calls = defaultdict(list)
        for row in RollCall.objects.filter(**period):
            self._calls[row.classroom_id, row.date].append(row)
        self._active_days = {day for _, day in (*self._check_ins, *self._calls)}

    def is_school_day(self, day: date) -> bool:
        """Ni appel ni arrivée dans toute l'école : sans doute un jour férié."""
        return day < self.payroll.settings.check_in_since or day in self._active_days

    def check_in(self, teacher_id, item) -> CheckIn | None:
        return _covering(self._check_ins[teacher_id, item.date], item)

    def roll_call(self, item) -> RollCall | None:
        return _covering(self._calls[item.classroom_id, item.date], item)

    def arrival_problem(self, teacher_id, item, max_late: int | None = None) -> str:
        """Ce qui empêche de compter le cours côté enseignant. Vide : il est venu.

        `max_late` : minutes après le début ; sans limite, seule compte la fin du cours.
        """
        row = self.check_in(teacher_id, item)
        if row is None:
            early = item.date < self.payroll.settings.check_in_since
            return Cause.BEFORE_START if early else Cause.NO_CHECK_IN
        if row.status == Arrival.ABSENT:
            return Cause.ABSENT
        late = minutes_between(item.start_time, row.arrived_at)
        if row.arrived_at >= item.end_time or (max_late is not None and late > max_late):
            return Cause.TOO_LATE
        return ""


def _covering(rows: Iterable, item):
    return next(
        (r for r in rows if r.start_time < item.end_time and item.start_time < r.end_time), None
    )


def minutes_between(start, end) -> int:
    """Négatif si `end` est avant `start`."""
    return (end.hour - start.hour) * 60 + end.minute - start.minute
