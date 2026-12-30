"""Arrivées attendues, d'après l'emploi du temps et le réglage de l'école."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta

from apps.academics.models import Teacher
from apps.scheduling.models import Room
from apps.scheduling.weeks import (
    CANCELLED,
    MOVED_AWAY,
    Lesson,
    active_year,
    lessons_of_week,
    monday_of,
)
from apps.tenants.models import School, SchoolSettings
from apps.tenants.presence_settings import RollCallMode

from .models import Arrival, CheckIn

ON_TIME, LATE, ABSENT = "ON_TIME", "LATE", "ABSENT"
MISSING, WAITING = "MISSING", "WAITING"
STATES = [ON_TIME, LATE, ABSENT, MISSING, WAITING]


@dataclass
class Shift:
    """Une arrivée attendue. `check_in` est vide tant que rien n'est noté."""

    teacher: Teacher
    date: date
    start_time: time
    end_time: time
    label: str
    lessons: list[Lesson] = field(default_factory=list)
    check_in: CheckIn | None = None

    def overlaps(self, other) -> bool:
        return (
            (self.teacher.pk, self.date) == (other.teacher_id, other.date)
            and self.start_time < other.end_time
            and other.start_time < self.end_time
        )

    def lesson_at(self, moment: time) -> Lesson | None:
        """Le cours commencé, sinon le premier."""
        begun = [lesson for lesson in self.lessons if lesson.period.start_time <= moment]
        return (begun or self.lessons[:1] or [None])[-1]

    @property
    def expected_room(self) -> str:
        if self.check_in:
            return self.check_in.expected_room
        room: Room | None = self.lessons[0].room if self.lessons else None
        return room.name if room else ""

    def state(self, now: datetime, late_after: int) -> str:
        if self.check_in:
            if self.check_in.status == Arrival.ABSENT:
                return ABSENT
            return LATE if self.check_in.late_minutes else ON_TIME
        limit = datetime.combine(self.date, self.start_time) + timedelta(minutes=late_after)
        return MISSING if now.replace(tzinfo=None) >= limit else WAITING


def _shift(lessons: list[Lesson], label: str) -> Shift:
    first, last = lessons[0], lessons[-1]
    return Shift(
        first.substitute or first.entry.teacher,
        first.date,
        first.period.start_time,
        last.period.end_time,
        label,
        lessons,
    )


def _group(lessons: list[Lesson], settings: SchoolSettings) -> list[Shift]:
    """Une arrivée par cours, ou une par demi-journée, selon l'école."""
    if settings.check_in_mode == RollCallMode.LESSON:
        return [_shift([lesson], lesson.entry.subject.name) for lesson in lessons]
    halves = defaultdict(list)
    for lesson in lessons:  # déjà triés par date et par heure
        afternoon = lesson.period.start_time >= settings.afternoon_starts_at
        teacher = lesson.substitute or lesson.entry.teacher
        halves[teacher.pk, lesson.date, afternoon].append(lesson)
    return [
        _shift(items, "Après-midi" if afternoon else "Matin")
        for (_teacher, _date, afternoon), items in halves.items()
    ]


def _expected(school, settings, first: date, last: date, teacher) -> list[Shift]:
    """Rien avant la mise en route du pointage : personne ne pouvait pointer."""
    if not settings.check_in_enabled or settings.check_in_since is None:
        return []
    first = max(first, settings.check_in_since)
    year, monday, lessons = active_year(school), monday_of(first), []
    while monday <= last:
        lessons += lessons_of_week(year, monday, teacher=teacher)
        monday += timedelta(days=7)
    kept = [
        lesson
        for lesson in lessons
        if first <= lesson.date <= last
        and lesson.status not in (CANCELLED, MOVED_AWAY)
        # Un enseignant remplacé n'est pas attendu ; son remplaçant l'est.
        and (teacher is None or (lesson.substitute or lesson.entry.teacher) == teacher)
    ]
    return _group(kept, settings)


def shifts_between(
    school: School,
    settings: SchoolSettings,
    first: date,
    last: date,
    teacher: Teacher | None = None,
) -> list[Shift]:
    """Arrivées notées, puis celles qui manquent encore.

    Une arrivée notée garde sa place même si l'emploi du temps ou le réglage a changé
    depuis : un cours qu'elle couvre déjà n'est pas demandé une seconde fois.
    """
    noted = CheckIn.objects.filter(school=school, date__range=(first, last))
    if teacher is not None:
        noted = noted.filter(teacher=teacher)
    noted = list(noted.select_related("teacher", "noted_by"))
    expected = _expected(school, settings, first, last, teacher)
    shifts = [
        Shift(
            row.teacher,
            row.date,
            row.start_time,
            row.end_time,
            row.label,
            [lesson for shift in expected if shift.overlaps(row) for lesson in shift.lessons],
            row,
        )
        for row in noted
    ]
    shifts += [shift for shift in expected if not any(shift.overlaps(row) for row in noted)]
    return sorted(shifts, key=lambda s: (s.date, s.start_time, s.teacher.last_name, s.teacher.pk))
