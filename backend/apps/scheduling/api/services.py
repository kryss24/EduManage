"""Cours de la semaine et changements ponctuels."""

from __future__ import annotations

from django.db import transaction
from rest_framework.exceptions import NotFound, ValidationError

from apps.academics.api.services.assignments import lock_open_year
from apps.academics.api.services.enrollments import lock_school
from apps.academics.models import Subject
from apps.scheduling.models import Period, Room, TimetableChange, TimetableEntry
from apps.scheduling.occupancy import (
    Occupant,
    ensure_free_on,
    ensure_free_weekly,
    occupant_of,
)
from apps.scheduling.weeks import school_days

from .settings_services import audit

Kind = TimetableChange.Kind


def _describe(entry: TimetableEntry) -> dict:
    return {
        "classroom": str(entry.classroom_id),
        "subject": str(entry.subject_id),
        "teacher": str(entry.teacher_id),
        "room": str(entry.room_id) if entry.room_id else None,
        "day": entry.day,
        "period": str(entry.period_id),
    }


def _check_place(school, day: int, period: Period, room: Room | None, fields=None) -> None:
    fields = fields or {"day": "day", "period": "period", "room": "room"}
    if day not in school_days(school):
        raise ValidationError({fields["day"]: ["Ce n'est pas un jour de cours."]})
    if period.is_break:
        raise ValidationError({fields["period"]: ["Une pause ne reçoit pas de cours."]})
    if room is not None and not room.is_active:
        raise ValidationError({fields["room"]: ["Cette salle est désactivée."]})


def _reload(entry: TimetableEntry) -> TimetableEntry:
    """Relu sous verrou : le cours a pu changer ou disparaître entre-temps."""
    related = ("academic_year", "classroom", "subject", "teacher", "room", "period", "school")
    entry = TimetableEntry.objects.select_related(*related).filter(pk=entry.pk).first()
    if entry is None:
        raise NotFound("Cours introuvable.")
    return entry


@transaction.atomic
def add_entry(school, data: dict, request) -> TimetableEntry:
    lock_school(school)
    subject = Subject.objects.select_related("classroom", "teacher").get(pk=data["subject"].pk)
    classroom, room = subject.classroom, data.get("room")
    year = lock_open_year(classroom)
    _check_place(school, data["day"], data["period"], room)
    wanted = Occupant(classroom, subject.teacher, room)
    ensure_free_weekly(year.pk, data["day"], data["period"], wanted)
    entry = TimetableEntry.objects.create(
        school=school,
        academic_year=year,
        classroom=classroom,
        subject=subject,
        teacher=subject.teacher,
        room=room,
        day=data["day"],
        period=data["period"],
    )
    audit(request, "create_timetable_entry", entry, _describe(entry))
    return entry


@transaction.atomic
def update_entry(entry: TimetableEntry, data: dict, request) -> TimetableEntry:
    """Change la matière ou la salle ; pour un autre moment, le cours se retire et se replace."""
    lock_school(entry.school)
    entry = _reload(entry)
    lock_open_year(entry.classroom)
    old = _describe(entry)
    if "subject" in data:
        subject = Subject.objects.select_related("teacher").get(pk=data["subject"].pk)
        entry.subject, entry.teacher = subject, subject.teacher
    if "room" in data and data["room"] != entry.room:
        _check_place(entry.school, entry.day, entry.period, data["room"])
        entry.room = data["room"]
    entry.clean()
    ensure_free_weekly(
        entry.academic_year_id, entry.day, entry.period, occupant_of(entry), [entry.pk]
    )
    entry.save()
    audit(request, "update_timetable_entry", entry, {"old": old, "new": _describe(entry)})
    return entry


@transaction.atomic
def delete_entry(entry: TimetableEntry, request) -> None:
    lock_school(entry.school)
    entry = _reload(entry)
    lock_open_year(entry.classroom)
    changes = entry.changes.count()
    audit(request, "delete_timetable_entry", entry, {**_describe(entry), "changes": changes})
    entry.delete()


def _check_date(entry: TimetableEntry, day, field: str) -> None:
    year = entry.academic_year
    if not year.start_date <= day <= year.end_date:
        raise ValidationError({field: ["Cette date est hors de l'année scolaire."]})


def _prepare_move(entry: TimetableEntry, data: dict) -> None:
    day, period = data["new_date"], data["new_period"]
    room = data.setdefault("new_room", entry.room)
    _check_date(entry, day, "new_date")
    fields = {"day": "new_date", "period": "new_period", "room": "new_room"}
    _check_place(entry.school, day.isoweekday(), period, room, fields)
    if (day, period, room) == (data["date"], entry.period, entry.room):
        raise ValidationError({"new_period": ["Le cours est déjà à cette place."]})
    wanted = Occupant(entry.classroom, entry.teacher, room)
    # Quitter sa place ne libère que ce jour-là : la semaine suivante, le cours y est encore.
    leaves = [entry.pk] if day == data["date"] else []
    ensure_free_on(entry.academic_year_id, day, period, wanted, leaves)


def _prepare_replacement(entry: TimetableEntry, data: dict) -> None:
    substitute = data["substitute"]
    if substitute == entry.teacher:
        raise ValidationError({"substitute": ["Cet enseignant donne déjà ce cours."]})
    if not substitute.is_active:
        raise ValidationError({"substitute": ["Cet enseignant est désactivé."]})
    wanted = Occupant(entry.classroom, substitute, entry.room)
    ensure_free_on(entry.academic_year_id, data["date"], entry.period, wanted, [entry.pk])


@transaction.atomic
def change_lesson(data: dict, request) -> TimetableChange:
    entry = data.pop("entry")
    lock_school(entry.school)
    entry = _reload(entry)
    lock_open_year(entry.classroom)
    _check_date(entry, data["date"], "date")
    if data["date"].isoweekday() != entry.day:
        raise ValidationError({"date": ["Ce cours n'a pas lieu ce jour-là."]})
    if entry.changes.filter(date=data["date"]).exists():
        raise ValidationError(
            {"date": ["Ce cours est déjà changé ce jour-là : revenez d'abord au cours prévu."]}
        )
    if data["kind"] == Kind.MOVED:
        _prepare_move(entry, data)
    elif data["kind"] == Kind.REPLACED:
        _prepare_replacement(entry, data)
    change = TimetableChange.objects.create(
        school=entry.school, entry=entry, created_by=request.user, **data
    )
    # Sans le motif : il peut parler de la santé de quelqu'un.
    metadata = {"entry": str(entry.pk), "date": str(change.date), "kind": change.kind}
    audit(request, "change_lesson", change, metadata)
    return change


@transaction.atomic
def undo_change(change: TimetableChange, request) -> None:
    """Rétablit le cours prévu, si sa place n'a pas été reprise ce jour-là."""
    lock_school(change.school)
    entry = _reload(change.entry)
    lock_open_year(entry.classroom)
    year, wanted = entry.academic_year_id, occupant_of(entry)
    ensure_free_on(year, change.date, entry.period, wanted, [entry.pk])
    metadata = {"entry": str(entry.pk), "date": str(change.date), "kind": change.kind}
    audit(request, "undo_lesson_change", change, metadata)
    change.delete()
