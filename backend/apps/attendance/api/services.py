"""Faire un appel et corriger un appel terminé."""

from __future__ import annotations

from datetime import date, datetime, time, timedelta

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import NotFound, ValidationError

from apps.academics.api.services import school_today
from apps.academics.api.services.assignments import lock_open_year
from apps.academics.api.services.context import school_zone
from apps.academics.api.services.enrollments import lock_school
from apps.academics.models import Classroom, Student
from apps.accounts.features import AccessLevel, access_level_for, level_satisfies
from apps.attendance.models import Absence, Mark, RollCall, RollCallCorrection
from apps.attendance.phone_clock import Moment, moment_of
from apps.attendance.signals import roll_call_closed, roll_call_corrected
from apps.attendance.slots import Slot, slots_of_day
from apps.badges.readings import save_readings
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.grades.api.gradebook import class_roster
from apps.tenants.models import School, SchoolSettings
from apps.tenants.plans import check_in_active
from apps.tenants.school_settings import get_school_settings


def is_direction(user) -> bool:
    return level_satisfies(access_level_for(user.role, "attendance"), AccessLevel.ADMIN)


def audit(request, action: str, instance, metadata: dict) -> None:
    record_audit(
        request,
        action=action,
        entity_type=type(instance).__name__,
        entity_id=instance.pk,
        metadata=metadata,
        school=instance.school,
    )


def visible_slots(
    school: School, settings: SchoolSettings, day: date, user, classroom: Classroom | None = None
) -> list[Slot]:
    """Toute l'école pour la direction ; ses cours, remplacements compris, pour l'enseignant."""
    slots = slots_of_day(school, settings, day, classroom)
    if is_direction(user):
        return slots
    return [
        slot
        for slot in slots
        if any(teacher.user_id == user.pk for teacher in slot.teachers)
        or (slot.roll_call and slot.roll_call.done_by_id == user.pk)
    ]


def find_slot(
    school: School, settings: SchoolSettings, user, classroom: Classroom, day: date, start: time
) -> Slot:
    for slot in visible_slots(school, settings, day, user, classroom):
        if slot.start_time == start:
            return slot
    raise NotFound("Aucun appel n'est prévu à ce moment.")


def roll_call_clock(school: School, settings: SchoolSettings) -> datetime:
    """Heure à laquelle un cours compte comme commencé : l'appel s'ouvre avec le pointage."""
    early = settings.check_in_opens_before if check_in_active(school, settings) else 0
    return timezone.now().astimezone(school_zone(school)) + timedelta(minutes=early)


def _check_moment(slot: Slot, settings: SchoolSettings, user, moment: Moment) -> None:
    school = slot.classroom.school
    now, clock = timezone.now().astimezone(school_zone(school)), roll_call_clock(school, settings)
    if (slot.date, slot.start_time) > (clock.date(), clock.time()):
        raise BusinessError("Ce cours n'a pas encore commencé.", code="lesson_not_started")
    # Un appel gardé dans le téléphone compte pour le jour où il a été fait.
    day = moment.at.date() if moment.from_phone else now.date()
    if slot.date < day and not is_direction(user):
        raise BusinessError(
            "Cette journée est passée : demandez à la direction de faire l'appel.",
            code="roll_call_day_over",
        )


def _settled(mark: dict, settings: SchoolSettings) -> tuple[str, int]:
    """Sous le délai choisi par la direction, un retard compte comme une présence."""
    minutes = mark["late_minutes"] if mark["status"] == Mark.LATE else 0
    if mark["status"] == Mark.LATE and minutes < settings.late_after_minutes:
        return Mark.PRESENT.value, 0
    return mark["status"], minutes


def _by_student(marks: list[dict], pupils: dict) -> dict[Student, dict]:
    if any(mark["student"] not in pupils for mark in marks):
        raise ValidationError({"marks": ["Un élève ne fait pas partie de cette classe."]})
    found = {pupils[mark["student"]]: mark for mark in marks}
    if len(found) != len(marks):
        raise ValidationError({"marks": ["Un élève est présent deux fois dans la liste."]})
    return found


@transaction.atomic
def close_roll_call(school: School, data: dict, request) -> RollCall:
    """Seuls les absents et les retardataires sont envoyés ; les autres sont présents."""
    moment = moment_of(school, data.get("phone_time"))
    lock_school(school)
    settings = get_school_settings(school)
    classroom = data["classroom"]
    slot = find_slot(school, settings, request.user, classroom, data["date"], data["start_time"])
    if slot.roll_call:
        raise BusinessError("Cet appel est déjà terminé.", code="roll_call_already_done")
    lock_open_year(classroom)
    _check_moment(slot, settings, request.user, moment)
    pupils = {pupil.pk: pupil for pupil in class_roster(classroom)}
    if not pupils:
        raise BusinessError("Cette classe n'a aucun élève.", code="classroom_empty")
    sent = data["marks"]
    if moment.from_phone:  # un élève peut avoir changé de classe depuis
        sent = [mark for mark in sent if mark["student"] in pupils]
    marks = _by_student(sent, pupils)
    roll_call = RollCall.objects.create(
        school=school,
        classroom=classroom,
        date=slot.date,
        start_time=slot.start_time,
        end_time=slot.end_time,
        label=slot.label,
        minutes=slot.minutes,
        pupil_count=len(pupils),
        done_by=request.user,
        noted_at=moment.at if moment.from_phone else None,
        doubt=moment.doubt,
    )
    for student, mark in marks.items():
        _write(roll_call, student, *_settled(mark, settings))
    scanned = save_readings(roll_call, pupils, marks, data)
    audit(
        request,
        "close_roll_call",
        roll_call,
        {
            "classroom": str(classroom.pk),
            "date": str(slot.date),
            "start": f"{slot.start_time}",
            "scanned": scanned,
        },
    )
    transaction.on_commit(lambda: roll_call_closed.send_robust(RollCall, roll_call=roll_call))
    return roll_call


def _write(roll_call: RollCall, student: Student, status: str, minutes: int) -> None:
    kept = Absence.objects.filter(roll_call=roll_call, student=student).first()
    if status == Mark.PRESENT:
        if kept:
            kept.delete()
        return
    row = kept or Absence(school=roll_call.school, roll_call=roll_call, student=student)
    row.status, row.late_minutes = status, minutes
    row.save()


def pupils_of(roll_call: RollCall) -> list[Student]:
    """Élèves de la classe, et ceux partis depuis mais notés absents ce jour-là."""
    pupils = {pupil.pk: pupil for pupil in class_roster(roll_call.classroom)}
    for absence in roll_call.absences.select_related("student"):
        pupils.setdefault(absence.student_id, absence.student)
    return sorted(pupils.values(), key=lambda pupil: (pupil.last_name, pupil.first_name))


@transaction.atomic
def correct_roll_call(roll_call: RollCall, data: dict, request) -> None:
    lock_school(roll_call.school)
    lock_open_year(roll_call.classroom)
    settings = get_school_settings(roll_call.school)
    pupils = {pupil.pk: pupil for pupil in pupils_of(roll_call)}
    current = {row.student_id: (row.status, row.late_minutes) for row in roll_call.absences.all()}
    changed = []
    for student, mark in _by_student(data["marks"], pupils).items():
        old, new = current.get(student.pk, (Mark.PRESENT.value, 0)), _settled(mark, settings)
        if old == new:
            continue
        _write(roll_call, student, *new)
        RollCallCorrection.objects.create(
            school=roll_call.school,
            roll_call=roll_call,
            student=student,
            old_status=old[0],
            old_minutes=old[1],
            new_status=new[0],
            new_minutes=new[1],
            reason=data["reason"],
            corrected_by=request.user,
        )
        changed.append(student.pk)
    if not changed:
        raise BusinessError("Cette correction ne change rien.", code="nothing_to_correct")
    # Sans le motif : il peut parler de la santé d'un élève.
    audit(request, "correct_roll_call", roll_call, {"pupils": len(changed)})
    transaction.on_commit(
        lambda: roll_call_corrected.send_robust(RollCall, roll_call=roll_call, students=changed)
    )


def requested_day(school: School, day: date | None) -> date:
    return day or school_today(school)
