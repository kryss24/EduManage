"""Qui est déjà pris, et quand : seule source des refus de l'emploi du temps.

Ne dépend que des modèles : les services des matières et des affectations s'en servent.
À appeler sous le verrou de l'école, sinon deux écritures simultanées se croiseraient.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from django.db.models import Q
from django.utils import timezone

from apps.academics.models import Classroom, Teacher
from apps.core.exceptions import BusinessError

from .models import Period, Room, TimetableChange, TimetableEntry

Kind = TimetableChange.Kind
DAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]
_RELATED = ("classroom", "subject", "teacher", "room", "period")


@dataclass(frozen=True)
class Occupant:
    """Une classe avec son enseignant dans une salle, à un moment donné."""

    classroom: Classroom
    teacher: Teacher
    room: Room | None


def occupant_of(entry: TimetableEntry) -> Occupant:
    return Occupant(entry.classroom, entry.teacher, entry.room)


def _refuse(wanted: Occupant, others, when: str) -> None:
    for other in others:
        if other.classroom == wanted.classroom:
            raise BusinessError(
                f"La classe {wanted.classroom.name} a déjà cours {when}.", code="classroom_busy"
            )
        if other.teacher == wanted.teacher:
            raise BusinessError(
                f"{wanted.teacher} a déjà cours avec la classe {other.classroom.name} {when}.",
                code="teacher_busy",
            )
        if wanted.room is not None and other.room == wanted.room:
            raise BusinessError(
                f"{wanted.room.name} est déjà prise par la classe {other.classroom.name} {when}.",
                code="room_busy",
            )


def _entries(year_id, day: int, period: Period, exclude):
    entries = TimetableEntry.objects.filter(academic_year=year_id, day=day, period=period)
    return entries.exclude(pk__in=exclude).select_related(*_RELATED)


def occupants_on(year_id, day: date, period: Period, exclude=()) -> list[Occupant]:
    """Occupations réelles à cette date, changements ponctuels compris."""
    entries = list(_entries(year_id, day.isoweekday(), period, exclude))
    changes = {
        change.entry_id: change
        for change in TimetableChange.objects.filter(entry__in=entries, date=day).select_related(
            "substitute"
        )
    }
    found = []
    for entry in entries:
        change = changes.get(entry.pk)
        if change is None:
            found.append(occupant_of(entry))
        elif change.kind == Kind.REPLACED:
            found.append(Occupant(entry.classroom, change.substitute, entry.room))
    moved = TimetableChange.objects.filter(
        entry__academic_year=year_id, kind=Kind.MOVED, new_date=day, new_period=period
    ).exclude(entry__in=exclude)
    for change in moved.select_related("new_room", "entry__classroom", "entry__teacher"):
        found.append(Occupant(change.entry.classroom, change.entry.teacher, change.new_room))
    return found


def ensure_free_on(year_id, day: date, period: Period, wanted: Occupant, exclude=()) -> None:
    """Lève 409 si la classe, l'enseignant ou la salle est pris à cette date."""
    when = f"le {day:%d/%m/%Y} à {period.start_time:%H:%M}"
    _refuse(wanted, occupants_on(year_id, day, period, exclude), when)


def ensure_free_weekly(year_id, day: int, period: Period, wanted: Occupant, exclude=()) -> None:
    """Lève 409 si le cours en gêne un autre, chaque semaine ou à une date déjà changée."""
    when = f"le {DAYS[day - 1]} à {period.start_time:%H:%M}"
    _refuse(wanted, map(occupant_of, _entries(year_id, day, period, exclude)), when)
    changes = TimetableChange.objects.filter(entry__academic_year=year_id).filter(
        Q(kind=Kind.MOVED, new_period=period, new_date__iso_week_day=day)
        | Q(kind=Kind.REPLACED, entry__period=period, entry__day=day)
    )
    dates = {change.new_date or change.date for change in changes.exclude(entry__in=exclude)}
    for landing in sorted(d for d in dates if d >= timezone.localdate()):
        ensure_free_on(year_id, landing, period, wanted, exclude)


def give_lessons_to(subjects, teacher: Teacher) -> None:
    """Suit le changement d'enseignant d'une matière ; refuse s'il est déjà pris ailleurs."""
    entries = TimetableEntry.objects.filter(subject__in=subjects).exclude(teacher=teacher)
    for entry in entries.select_related(*_RELATED):
        wanted = Occupant(entry.classroom, teacher, entry.room)
        ensure_free_weekly(entry.academic_year_id, entry.day, entry.period, wanted, [entry.pk])
        entry.teacher = teacher
        entry.save()
