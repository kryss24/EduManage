"""Cours d'une semaine précise, changements ponctuels compris."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta

from django.db.models import Q

from apps.academics.models import AcademicYear, Classroom, Teacher
from apps.tenants.models import School
from apps.tenants.school_settings import get_school_settings

from .models import Period, Room, TimetableChange, TimetableEntry

PLANNED, MOVED_AWAY, MOVED_HERE = "PLANNED", "MOVED_AWAY", "MOVED_HERE"
CANCELLED, REPLACED = TimetableChange.Kind.CANCELLED, TimetableChange.Kind.REPLACED
STATUSES = [PLANNED, CANCELLED.value, REPLACED.value, MOVED_AWAY, MOVED_HERE]


@dataclass
class Lesson:
    """`MOVED_AWAY` : la place quittée ; `MOVED_HERE` : la nouvelle."""

    entry: TimetableEntry
    date: date
    period: Period
    room: Room | None
    status: str = PLANNED
    change: TimetableChange | None = None

    @property
    def substitute(self) -> Teacher | None:
        return self.change.substitute if self.change else None

    def concerns(self, *, teacher=None, room=None) -> bool:
        if teacher is not None:
            return teacher in (self.entry.teacher, self.substitute)
        return room is None or self.room == room


def monday_of(day: date) -> date:
    return day - timedelta(days=day.weekday())


def school_days(school: School) -> list[int]:
    return [int(day) for day in get_school_settings(school).school_days]


def active_year(school: School) -> AcademicYear | None:
    return AcademicYear.objects.filter(school=school, is_active=True).first()


def _entry_filter(changes, classroom, teacher, room) -> Q:
    if classroom is not None:
        return Q(classroom=classroom)
    if teacher is not None:
        return Q(teacher=teacher) | Q(pk__in=changes.filter(substitute=teacher).values("entry"))
    if room is not None:
        return Q(room=room) | Q(pk__in=changes.filter(new_room=room).values("entry"))
    return Q()


def _lessons_of(entry: TimetableEntry, changes, monday: date):
    """Le cours à sa date habituelle, puis ceux déplacés vers cette semaine."""
    usual = monday + timedelta(days=entry.day - 1)
    own = next((change for change in changes if change.date == usual), None)
    status = PLANNED if own is None else own.kind
    if status == TimetableChange.Kind.MOVED:
        status = MOVED_AWAY
    yield Lesson(entry, usual, entry.period, entry.room, status, own)
    for change in changes:
        if change.new_date and monday <= change.new_date < monday + timedelta(days=7):
            yield Lesson(
                entry, change.new_date, change.new_period, change.new_room, MOVED_HERE, change
            )


def lessons_of_week(
    year: AcademicYear | None,
    day: date,
    *,
    classroom: Classroom | None = None,
    teacher: Teacher | None = None,
    room: Room | None = None,
) -> list[Lesson]:
    """Cours de la semaine de `day` : une classe, un enseignant, une salle, ou toute l'école."""
    if year is None:
        return []
    monday = monday_of(day)
    week = (monday, monday + timedelta(days=6))
    changes = TimetableChange.objects.filter(entry__academic_year=year).filter(
        Q(date__range=week) | Q(new_date__range=week)
    )
    entries = list(
        TimetableEntry.objects.filter(academic_year=year)
        .filter(_entry_filter(changes, classroom, teacher, room))
        .select_related("classroom", "subject", "teacher", "room", "period")
    )
    by_entry = defaultdict(list)
    related = ("substitute", "new_period", "new_room", "created_by", "entry__period")
    for change in changes.filter(entry__in=entries).select_related(*related):
        by_entry[change.entry_id].append(change)
    lessons = [
        lesson
        for entry in entries
        for lesson in _lessons_of(entry, by_entry[entry.pk], monday)
        if year.start_date <= lesson.date <= year.end_date
        and lesson.concerns(teacher=teacher, room=room)
    ]
    return sorted(lessons, key=lambda lesson: (lesson.date, lesson.period.start_time))


def week_view(school: School, day: date, lessons: list[Lesson]) -> dict:
    """Une semaine prête à afficher ; `periods` et `school_days` dessinent la grille."""
    return {
        "monday": monday_of(day),
        "school_days": school_days(school),
        "periods": Period.objects.filter(school=school),
        "lessons": lessons,
    }
