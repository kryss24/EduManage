"""Les contrôles d'une journée. Chacun rend les situations trouvées, sans rien écrire."""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import date, datetime

from django.db.models import Sum

from apps.academics.models import Enrollment, Sequence
from apps.academics.models.people import Gender
from apps.attendance.models import Absence, Justification, Mark, RollCall
from apps.attendance.slots import slots_of_day
from apps.attendance.summary import hours_label, with_state
from apps.checkins.models import CheckIn
from apps.checkins.shifts import MISSING, shifts_between
from apps.scheduling.weeks import active_year
from apps.tenants.models import School, SchoolSettings
from apps.tenants.plans import check_in_active

from .models import FindingKind

Kind = FindingKind


@dataclass(frozen=True)
class Situation:
    kind: str
    key: str
    label: str
    day: date
    links: dict = field(default_factory=dict)  # élève, enseignant, classe, appel…


@dataclass(frozen=True)
class Checkup:
    """L'école, ses réglages et son heure locale."""

    school: School
    settings: SchoolSettings
    now: datetime


def _is_school_day(checkup: Checkup, day: date) -> bool:
    """Ni appel ni arrivée de toute la journée : sans doute un jour férié, à ne pas signaler."""
    rows = {"school": checkup.school, "date": day}
    return RollCall.objects.filter(**rows).exists() or CheckIn.objects.filter(**rows).exists()


def missing_check_ins(checkup: Checkup, day: date) -> Iterator[Situation]:
    settings = checkup.settings
    if not check_in_active(checkup.school, settings) or not _is_school_day(checkup, day):
        return
    for shift in shifts_between(checkup.school, settings, day, day):
        if shift.state(checkup.now, settings.check_in_late_after) == MISSING:
            classroom = shift.lessons[0].entry.classroom if shift.lessons else None
            yield Situation(
                Kind.MISSING_CHECK_IN,
                f"check-in:{shift.teacher.pk}:{day}:{shift.start_time:%H:%M}",
                Kind.MISSING_CHECK_IN.label,
                day,
                {"teacher": shift.teacher, "classroom": classroom, "time": shift.start_time},
            )


def missing_roll_calls(checkup: Checkup, day: date) -> Iterator[Situation]:
    """À la fin du cours. Rien tant que l'école n'a fait aucun appel dans l'année."""
    if not _is_school_day(checkup, day):
        return
    school, year = checkup.school, active_year(checkup.school)
    if year is None or not RollCall.objects.filter(classroom__academic_year=year).exists():
        return
    enrolled = Enrollment.objects.filter(academic_year=year, student__is_active=True)
    with_pupils = set(enrolled.values_list("classroom_id", flat=True))
    local = checkup.now.replace(tzinfo=None)
    for slot in slots_of_day(school, checkup.settings, day):
        over = datetime.combine(day, slot.end_time) <= local
        if slot.roll_call or not over or slot.classroom.pk not in with_pupils:
            continue
        yield Situation(
            Kind.MISSING_ROLL_CALL,
            f"roll-call:{slot.classroom.pk}:{day}:{slot.start_time:%H:%M}",
            Kind.MISSING_ROLL_CALL.label,
            day,
            {
                "teacher": slot.teachers[0] if slot.teachers else None,
                "classroom": slot.classroom,
                "time": slot.start_time,
            },
        )


def wrong_rooms(checkup: Checkup, day: date) -> Iterator[Situation]:
    """Une arrivée reprise par la direction est déjà vérifiée."""
    rows = CheckIn.objects.filter(
        school=checkup.school, date=day, wrong_room=True, noted_by__isnull=True
    )
    for row in rows.select_related("teacher"):
        yield Situation(
            Kind.WRONG_ROOM,
            f"room:{row.pk}",
            Kind.WRONG_ROOM.label,
            day,
            {"teacher": row.teacher, "check_in": row, "time": row.arrived_at},
        )


def phone_clocks(checkup: Checkup, day: date) -> Iterator[Situation]:
    """Appels et arrivées enregistrés sans réseau, à une heure douteuse."""
    arrivals = CheckIn.objects.filter(school=checkup.school, date=day).exclude(doubt="")
    for row in arrivals.select_related("teacher"):
        links = {"teacher": row.teacher, "check_in": row, "time": row.arrived_at}
        yield Situation(Kind.PHONE_CLOCK, f"clock-in:{row.pk}", row.get_doubt_display(), day, links)
    calls = RollCall.objects.filter(school=checkup.school, date=day).exclude(doubt="")
    for call in calls.select_related("classroom"):
        links = {"classroom": call.classroom, "roll_call": call, "time": call.start_time}
        yield Situation(
            Kind.PHONE_CLOCK, f"clock-call:{call.pk}", call.get_doubt_display(), day, links
        )


def _left_label(student, before: RollCall, after: RollCall, settings: SchoolSettings) -> str:
    e = "e" if student.gender == Gender.FEMALE else ""
    limit = settings.afternoon_starts_at
    if before.start_time < limit <= after.start_time:
        return f"Présent{e} le matin, absent{e} l'après-midi"
    return f"Présent{e} à {before.start_time:%H:%M}, absent{e} à {after.start_time:%H:%M}"


def _justified(school: School, day: date) -> set:
    accepted = Justification.objects.filter(
        school=school,
        status=Justification.Status.ACCEPTED,
        start_date__lte=day,
        end_date__gte=day,
    )
    return set(accepted.values_list("student_id", flat=True))


def left_during_day(checkup: Checkup, day: date) -> Iterator[Situation]:
    """Présent à un appel, absent au suivant : une fois par élève et par jour."""
    calls = RollCall.objects.filter(school=checkup.school, date=day).select_related("classroom")
    by_classroom = defaultdict(list)
    for call in calls.prefetch_related("absences__student").order_by("start_time"):
        by_classroom[call.classroom_id].append(call)
    seen = _justified(checkup.school, day)
    for classroom_calls in by_classroom.values():
        absent = [
            {row.student_id: row.student for row in call.absences.all() if row.status == "ABSENT"}
            for call in classroom_calls
        ]
        for number, call in enumerate(classroom_calls[1:], start=1):
            for student_id, student in absent[number].items():
                if student_id in seen or student_id in absent[number - 1]:
                    continue
                seen.add(student_id)
                label = _left_label(student, classroom_calls[number - 1], call, checkup.settings)
                links = {"student": student, "classroom": call.classroom, "roll_call": call}
                yield Situation(
                    Kind.LEFT_DURING_DAY,
                    f"left:{student_id}:{day}",
                    label,
                    day,
                    {**links, "time": call.start_time},
                )


def repeated_absences(checkup: Checkup, day: date) -> Iterator[Situation]:
    """Un constat à chaque palier : 10 h, 20 h, 30 h… non justifiées dans la séquence."""
    year = active_year(checkup.school)
    sequence = Sequence.objects.filter(
        academic_year=year, start_date__lte=day, end_date__gte=day
    ).first()
    if year is None or sequence is None:
        return
    step = checkup.settings.repeated_absence_hours * 60
    absences = Absence.objects.filter(
        school=checkup.school,
        status=Mark.ABSENT,
        roll_call__date__range=(sequence.start_date, sequence.end_date),
    )
    unjustified = with_state(absences.order_by()).exclude(state=Justification.Status.ACCEPTED)
    totals = dict(
        unjustified.values("student")
        .annotate(minutes=Sum("roll_call__minutes"))
        .filter(minutes__gte=step)
        .values_list("student", "minutes")
    )
    enrollments = Enrollment.objects.filter(
        academic_year=year, student__in=totals, student__is_active=True
    )
    for enrollment in enrollments.select_related("student", "classroom"):
        minutes = totals[enrollment.student_id]
        yield Situation(
            Kind.REPEATED_ABSENCES,
            f"absences:{enrollment.student_id}:{sequence.pk}:{minutes // step}",
            f"{hours_label(minutes)} d'absence non justifiées",
            day,
            {"student": enrollment.student, "classroom": enrollment.classroom},
        )


# Réglage de l'école → contrôle.
DAY_RULES = {
    "check_missing_check_in": (Kind.MISSING_CHECK_IN, missing_check_ins),
    "check_missing_roll_call": (Kind.MISSING_ROLL_CALL, missing_roll_calls),
    "check_wrong_room": (Kind.WRONG_ROOM, wrong_rooms),
    "check_left_during_day": (Kind.LEFT_DURING_DAY, left_during_day),
    "check_phone_clock": (Kind.PHONE_CLOCK, phone_clocks),
}
