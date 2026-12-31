"""Semaine d'un enseignant, à garder dans son téléphone avant de perdre le réseau."""

from __future__ import annotations

from datetime import timedelta

from django.utils import timezone

from apps.academics.api.services.context import school_zone
from apps.academics.models import Teacher
from apps.attendance.slots import Slot, slots_of_day
from apps.checkins.shifts import shifts_between
from apps.grades.api.gradebook import class_roster
from apps.tenants.models import School
from apps.tenants.plans import check_in_active
from apps.tenants.school_settings import get_school_settings

from .cards import card_codes
from .readings import photo_urls

DAYS = 7


def _class_lists(slots: list[Slot]) -> list[dict]:
    """Une seule liste par classe, même avec dix appels dans la semaine."""
    classrooms = {slot.classroom.pk: slot.classroom for slot in slots}
    lists = []
    for classroom in classrooms.values():
        pupils = class_roster(classroom)
        ids = [pupil.pk for pupil in pupils]
        codes, photos = card_codes(classroom, ids), photo_urls(ids)
        lists.append(
            {
                "id": classroom.pk,
                "name": classroom.name,
                "pupils": [
                    {
                        "id": pupil.pk,
                        "first_name": pupil.first_name,
                        "last_name": pupil.last_name,
                        "photo_url": photos.get(pupil.pk),
                        "card_code": codes.get(pupil.pk),
                    }
                    for pupil in pupils
                ],
            }
        )
    return lists


def offline_week(school: School, user) -> dict:
    """Seulement ses propres cours, même pour une directrice qui enseigne."""
    settings, now = get_school_settings(school), timezone.now()
    today = now.astimezone(school_zone(school)).date()
    days = [today + timedelta(days=offset) for offset in range(DAYS)]
    teacher = Teacher.objects.filter(school=school, user=user, is_active=True).first()
    slots, shifts, active = [], [], check_in_active(school, settings)
    if teacher:
        slots = [
            slot
            for day in days
            for slot in slots_of_day(school, settings, day)
            if teacher in slot.teachers
        ]
        if active:
            shifts = shifts_between(school, settings, days[0], days[-1], teacher)
    return {
        "server_time": now,
        "timezone": school.timezone,
        "until": days[-1],
        "late_after_minutes": settings.late_after_minutes,
        "opens_before": settings.check_in_opens_before if active else 0,
        "slots": slots,
        "classrooms": _class_lists(slots),
        "check_in": {
            "active": active and teacher is not None,
            "opens_before": settings.check_in_opens_before,
            "late_after": settings.check_in_late_after,
            "shifts": shifts,
        },
    }
