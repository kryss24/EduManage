"""Créer, lire et remplacer la carte d'un élève."""

from __future__ import annotations

from collections.abc import Iterable

from django.db import transaction
from django.utils import timezone

from apps.academics.api.services.context import school_zone
from apps.academics.api.services.enrollments import lock_school
from apps.academics.models import AcademicYear, Classroom, Student
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.scheduling.weeks import active_year
from apps.tenants.plans import ensure_feature, limits_for

from .models import CardReading, PupilCard

NEW_YEAR = "Nouvelle année"


def cards_in_service(year: AcademicYear, student_ids: Iterable):
    return PupilCard.objects.filter(
        academic_year=year, student__in=student_ids, replaced_at__isnull=True
    )


def card_codes(classroom: Classroom, student_ids: Iterable) -> dict:
    """`{élève: code}` des cartes en service ; vide si l'offre n'a pas le scan."""
    if not limits_for(classroom.school).pupil_badges:
        return {}
    cards = cards_in_service(classroom.academic_year, student_ids)
    return {card.student_id: card.code for card in cards}


@transaction.atomic
def codes_to_print(classroom: Classroom, students: list[Student]) -> dict:
    """Comme `card_codes`, en créant les cartes qui manquent : imprimer met en service."""
    school = classroom.school
    if not limits_for(school).pupil_badges:
        return {}
    lock_school(school)
    codes = card_codes(classroom, [student.pk for student in students])
    created = PupilCard.objects.bulk_create(
        PupilCard(school=school, student=student, academic_year=classroom.academic_year)
        for student in students
        if student.pk not in codes
    )
    return codes | {card.student_id: card.code for card in created}


def _old_card(card: PupilCard, zone) -> dict:
    """Une carte jamais remplacée s'arrête avec son année scolaire."""
    replaced = card.replaced_at
    return {
        "id": card.pk,
        "created_at": card.created_at,
        "ended_on": replaced.astimezone(zone).date() if replaced else card.academic_year.end_date,
        "remark": card.remark if replaced else NEW_YEAR,
        "replaced_by": card.replaced_by.get_full_name() if card.replaced_by else None,
    }


def card_state(student: Student) -> dict:
    school = student.school
    year = active_year(school)
    cards = list(
        PupilCard.objects.filter(student=student).select_related("academic_year", "replaced_by")
    )
    current = next(
        (c for c in cards if c.replaced_at is None and year and c.academic_year_id == year.pk), None
    )
    readings = CardReading.objects.filter(card=current, card__isnull=False)
    last = readings.order_by("-read_at").first()
    return {
        "active": limits_for(school).pupil_badges,
        "current": current
        and {
            "code": current.code,
            "created_at": current.created_at,
            "last_read_at": last and last.read_at,
        },
        "previous": [_old_card(card, school_zone(school)) for card in cards if card != current],
    }


@transaction.atomic
def replace_card(student: Student, remark: str, request) -> None:
    """L'ancienne carte est refusée aussitôt ; la nouvelle reste à imprimer."""
    school = student.school
    lock_school(school)
    ensure_feature(school, "pupil_badges")
    year = active_year(school)
    card = year and cards_in_service(year, [student.pk]).first()
    if not card:
        raise BusinessError("Cet élève n'a pas encore de carte.", code="no_card")
    card.replaced_at, card.replaced_by, card.remark = timezone.now(), request.user, remark
    card.save()
    PupilCard.objects.create(school=school, student=student, academic_year=year)
    record_audit(
        request,
        action="replace_pupil_card",
        entity_type="Student",
        entity_id=student.pk,
        metadata={},
        school=school,
    )
