"""Appels attendus un jour donné, d'après l'emploi du temps et le réglage de l'école."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, time

from django.db.models import Count, Q

from apps.academics.models import Classroom, Teacher
from apps.scheduling.weeks import CANCELLED, MOVED_AWAY, Lesson, active_year, lessons_of_week
from apps.tenants.models import School, SchoolSettings
from apps.tenants.presence_settings import RollCallMode

from .models import RollCall


@dataclass
class Slot:
    """Un appel fait ou à faire. `roll_call` est vide tant qu'il n'est pas terminé."""

    classroom: Classroom
    date: date
    start_time: time
    end_time: time
    label: str
    minutes: int = 0
    teachers: list[Teacher] = field(default_factory=list)
    roll_call: RollCall | None = None

    def overlaps(self, other) -> bool:
        return (
            self.classroom.pk == other.classroom_id
            and self.start_time < other.end_time
            and other.start_time < self.end_time
        )


def _minutes(start: time, end: time) -> int:
    day = date.min
    return int((datetime.combine(day, end) - datetime.combine(day, start)).total_seconds() // 60)


def _slot(lessons: list[Lesson], label: str) -> Slot:
    first, last = lessons[0], lessons[-1]
    teachers = [lesson.substitute or lesson.entry.teacher for lesson in lessons]
    return Slot(
        first.entry.classroom,
        first.date,
        first.period.start_time,
        last.period.end_time,
        label,
        sum(_minutes(lesson.period.start_time, lesson.period.end_time) for lesson in lessons),
        list(dict.fromkeys(teachers)),
    )


def expected_slots(
    school: School, settings: SchoolSettings, day: date, classroom: Classroom | None = None
) -> list[Slot]:
    """Un appel par cours, ou un le matin et un l'après-midi, selon l'école."""
    lessons = [
        lesson
        for lesson in lessons_of_week(active_year(school), day, classroom=classroom)
        if lesson.date == day and lesson.status not in (CANCELLED, MOVED_AWAY)
    ]
    if settings.roll_call_mode == RollCallMode.LESSON:
        return [_slot([lesson], lesson.entry.subject.name) for lesson in lessons]
    halves = defaultdict(list)
    for lesson in lessons:  # déjà triés par heure
        afternoon = lesson.period.start_time >= settings.afternoon_starts_at
        halves[lesson.entry.classroom_id, afternoon].append(lesson)
    return [
        _slot(items, "Après-midi" if afternoon else "Matin")
        for (_classroom, afternoon), items in halves.items()
    ]


def _done_slot(roll_call: RollCall, expected: list[Slot]) -> Slot:
    teachers = [t for slot in expected if slot.overlaps(roll_call) for t in slot.teachers]
    return Slot(
        roll_call.classroom,
        roll_call.date,
        roll_call.start_time,
        roll_call.end_time,
        roll_call.label,
        roll_call.minutes,
        list(dict.fromkeys(teachers)),
        roll_call,
    )


def slots_of_day(
    school: School, settings: SchoolSettings, day: date, classroom: Classroom | None = None
) -> list[Slot]:
    """Appels terminés, puis ceux qui restent à faire.

    Un appel terminé garde sa place même si l'emploi du temps ou le réglage a changé
    depuis : un cours qu'il couvre déjà n'est pas demandé une seconde fois.
    """
    expected = expected_slots(school, settings, day, classroom)
    done = RollCall.objects.filter(school=school, date=day).select_related("classroom", "done_by")
    done = done.annotate(without_card=Count("readings", filter=Q(readings__read_at__isnull=True)))
    if classroom is not None:
        done = done.filter(classroom=classroom)
    done = list(done)
    slots = [_done_slot(roll_call, expected) for roll_call in done]
    slots += [slot for slot in expected if not any(slot.overlaps(item) for item in done)]
    return sorted(slots, key=lambda slot: (slot.start_time, slot.classroom.name))
