"""Pointer en scannant le QR d'une salle ; noter ou corriger une arrivée."""

from __future__ import annotations

import uuid
from datetime import date, datetime, time, timedelta

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import NotFound, ValidationError

from apps.academics.api.services.context import school_zone
from apps.academics.api.services.enrollments import lock_school
from apps.academics.models import Teacher
from apps.attendance.api.services import audit, visible_slots
from apps.attendance.phone_clock import moment_of
from apps.attendance.slots import Slot
from apps.checkins.models import Arrival, CheckIn, CheckInCorrection, TeacherPhone
from apps.checkins.phones import use_phone
from apps.checkins.shifts import Shift, shifts_between
from apps.checkins.signals import check_in_noted
from apps.core.exceptions import BusinessError
from apps.scheduling.models import Room
from apps.tenants.models import School, SchoolSettings
from apps.tenants.plans import check_in_active, ensure_feature
from apps.tenants.school_settings import get_school_settings


def local_now(school: School) -> datetime:
    return timezone.now().astimezone(school_zone(school))


def ensure_active(school: School, settings: SchoolSettings) -> None:
    ensure_feature(school, "teacher_check_in")
    if not check_in_active(school, settings):
        raise BusinessError(
            "Le pointage n'est pas activé dans cette école.", code="check_in_disabled"
        )


def own_profile(school: School, user) -> Teacher:
    teacher = Teacher.objects.filter(school=school, user=user, is_active=True).first()
    if teacher is None:
        raise NotFound("Vous n'êtes pas enseignant dans cette école.")
    return teacher


def _bounds(shift: Shift, settings: SchoolSettings) -> tuple[datetime, datetime]:
    start = datetime.combine(shift.date, shift.start_time)
    opens = start - timedelta(minutes=settings.check_in_opens_before)
    return opens, datetime.combine(shift.date, shift.end_time)


def _late_minutes(start: time, arrived: time, settings: SchoolSettings) -> int:
    """Sous le délai choisi par la direction, l'enseignant est à l'heure."""
    late = (arrived.hour - start.hour) * 60 + arrived.minute - start.minute
    return late if late >= settings.check_in_late_after else 0


def current_shift(
    shifts: list[Shift], settings: SchoolSettings, now: datetime
) -> tuple[Shift | None, bool]:
    """L'arrivée à noter maintenant, sinon la prochaine ; `True` si le pointage est ouvert.

    Quand un cours finit pendant que le suivant s'ouvre, c'est le suivant qui compte.
    """
    moment = now.replace(tzinfo=None)
    bounds = [(shift, *_bounds(shift, settings)) for shift in shifts]
    if opened := [shift for shift, opens, ends in bounds if opens <= moment < ends]:
        return opened[-1], True
    return next((shift for shift, opens, _ends in bounds if moment < opens), None), False


def _scanned_room(school: School, code: str) -> Room:
    try:
        room = Room.objects.filter(school=school, is_active=True, qr_token=uuid.UUID(code)).first()
    except ValueError:
        room = None
    if room is None:
        raise BusinessError(
            "Ce QR n'est pas celui d'une salle de l'école, ou il a été renouvelé.",
            code="room_qr_unknown",
        )
    return room


def _open_shift(shifts: list[Shift], settings: SchoolSettings, now: datetime) -> Shift:
    shift, opened = current_shift(shifts, settings, now)
    if shift is None:
        raise BusinessError("Vous n'avez plus de cours aujourd'hui.", code="no_lesson_today")
    if not opened:
        opens, _ends = _bounds(shift, settings)
        raise BusinessError(f"Vous pourrez pointer à partir de {opens:%H:%M}.", code="too_early")
    return shift


@transaction.atomic
def scan(school: School, data: dict, request) -> tuple[Shift, str]:
    """Une seconde lecture du QR ne change rien : la première heure reste.

    Sans réseau, le scan arrive plus tard : l'heure du téléphone compte.
    """
    moment = moment_of(school, data.get("phone_time"))
    lock_school(school)
    settings = get_school_settings(school)
    ensure_active(school, settings)
    teacher = own_profile(school, request.user)
    room, now = _scanned_room(school, data["code"]), moment.at
    shifts = shifts_between(school, settings, now.date(), now.date(), teacher)
    shift = _open_shift(shifts, settings, now)
    cookie = use_phone(teacher, request)
    if shift.check_in:
        return shift, cookie
    lesson = shift.lesson_at(now.time())
    expected = lesson.room if lesson else None
    arrived = now.time().replace(second=0, microsecond=0)
    shift.check_in = CheckIn.objects.create(
        school=school,
        teacher=teacher,
        date=shift.date,
        start_time=shift.start_time,
        end_time=shift.end_time,
        label=shift.label,
        expected_room=expected.name if expected else "",
        status=Arrival.PRESENT,
        arrived_at=arrived,
        late_minutes=_late_minutes(shift.start_time, arrived, settings),
        scanned_room=room.name,
        wrong_room=expected is not None and expected != room,
        offline=moment.from_phone,
        doubt=moment.doubt,
    )
    metadata = {"date": str(shift.date), "room": str(room.pk)}
    audit(request, "check_in", shift.check_in, metadata)
    return shift, cookie


def roll_call_to_do(school: School, shift: Shift, user) -> Slot | None:
    """L'appel de la classe où l'enseignant entre, s'il reste à faire."""
    now = local_now(school)
    lesson = shift.lesson_at(now.time())
    if lesson is None:
        return None
    settings = get_school_settings(school)
    slots = visible_slots(school, settings, shift.date, user, lesson.entry.classroom)
    return next(
        (
            slot
            for slot in slots
            if slot.roll_call is None
            and slot.start_time <= lesson.period.start_time < slot.end_time
        ),
        None,
    )


def _find_shift(school, settings, teacher: Teacher, day: date, start: time) -> Shift:
    for shift in shifts_between(school, settings, day, day, teacher):
        if shift.start_time == start:
            return shift
    raise NotFound("Aucune arrivée n'est attendue à ce moment.")


def _check_note(shift: Shift, data: dict, settings: SchoolSettings, now: datetime) -> None:
    opens, _ends = _bounds(shift, settings)
    if now.replace(tzinfo=None) < opens:
        raise BusinessError("Ce cours n'a pas encore commencé.", code="lesson_not_started")
    arrived = data.get("arrived_at")
    if arrived is None:
        return
    if arrived >= shift.end_time:
        raise ValidationError({"arrived_at": ["L'arrivée vient après la fin du cours."]})
    if datetime.combine(shift.date, arrived) > now.replace(tzinfo=None):
        raise ValidationError({"arrived_at": ["Cette heure n'est pas encore passée."]})


@transaction.atomic
def note(school: School, data: dict, request) -> CheckIn:
    """La direction note une arrivée oubliée, ou change celle qui est notée."""
    lock_school(school)
    settings = get_school_settings(school)
    ensure_active(school, settings)
    shift = _find_shift(school, settings, data["teacher"], data["date"], data["start_time"])
    _check_note(shift, data, settings, local_now(school))
    arrived = data.get("arrived_at")
    row = shift.check_in
    old = (row.status, row.arrived_at) if row else ("", None)
    if old == (data["status"], arrived):
        raise BusinessError("Cette correction ne change rien.", code="nothing_to_correct")
    row = row or CheckIn(
        school=school,
        teacher=shift.teacher,
        date=shift.date,
        start_time=shift.start_time,
        end_time=shift.end_time,
        label=shift.label,
        expected_room=shift.expected_room,
    )
    row.status, row.arrived_at = data["status"], arrived
    row.late_minutes = _late_minutes(shift.start_time, arrived, settings) if arrived else 0
    row.noted_by, row.reason, row.doubt = request.user, data["reason"], ""
    row.save()
    CheckInCorrection.objects.create(
        school=school,
        check_in=row,
        old_status=old[0],
        old_time=old[1],
        new_status=row.status,
        new_time=row.arrived_at,
        reason=data["reason"],
        corrected_by=request.user,
    )
    # Sans le motif : il peut parler de la santé de l'enseignant.
    metadata = {"date": str(row.date), "old": old[0] or None, "new": row.status}
    audit(request, "note_check_in", row, metadata)
    transaction.on_commit(lambda: check_in_noted.send_robust(CheckIn, check_in=row))
    return row


@transaction.atomic
def unlink_phone(teacher: Teacher, request) -> None:
    lock_school(teacher.school)
    link = TeacherPhone.objects.filter(teacher=teacher).first()
    if link is None:
        raise BusinessError("Aucun téléphone n'est lié.", code="no_phone_linked")
    audit(request, "unlink_teacher_phone", link, {"teacher": str(teacher.pk)})
    link.delete()


@transaction.atomic
def renew_code(room: Room, request) -> None:
    lock_school(room.school)
    ensure_feature(room.school, "teacher_check_in")
    room.qr_token, room.qr_created_at = uuid.uuid4(), timezone.now()
    room.save(update_fields=["qr_token", "qr_created_at", "updated_at"])
    audit(request, "renew_room_qr", room, {"name": room.name})
