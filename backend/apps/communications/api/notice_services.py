"""Mots aux parents : écriture, validation et visibilité.

Aucun mot d'un enseignant n'atteint un parent sans l'accord de la direction :
le statut vient du rôle, jamais de la requête.
"""

from __future__ import annotations

from datetime import datetime

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import NotFound, ValidationError

from apps.academics.api.services.context import school_today
from apps.academics.models import Classroom, Student
from apps.accounts.models import User
from apps.accounts.scoping import classrooms_visible_to
from apps.communications.audience import Audience, current_enrollments
from apps.communications.children import children_of
from apps.communications.models import NoticeStatus, SchoolNotice
from apps.communications.notifications import forget_notice, notify_notice_published
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.tenants.models import School
from apps.tenants.plans import ensure_feature

from .access import is_direction


def visible_notices(user: User, school: School):
    notices = SchoolNotice.objects.for_school(school)
    if is_direction(user):
        return notices
    if user.role == User.Role.TEACHER:
        # Pas ceux qu'il a écrits depuis son poste de direction.
        return notices.filter(author=user).exclude(from_direction=True)
    if user.role != User.Role.PARENT:
        return notices.none()
    children = children_of(user)
    classrooms = current_enrollments(school).filter(student__in=children).values("classroom")
    return notices.filter(
        Q(visible_until__isnull=True) | Q(visible_until__gte=school_today(school)),
        Q(student__in=children)
        | Q(student__isnull=True, classroom__isnull=True)
        | Q(student__isnull=True, classroom__in=classrooms),
        status=NoticeStatus.PUBLISHED,
    )


def _audit(request, action: str, notice: SchoolNotice) -> None:
    record_audit(
        request,
        action=action,
        entity_type="SchoolNotice",
        entity_id=notice.id,
        metadata={
            "status": notice.status,
            "classroom": str(notice.classroom_id) if notice.classroom_id else None,
            "student": str(notice.student_id) if notice.student_id else None,
        },
        school=notice.school,
    )


def _target(user: User, school: School, classroom_id, student_id) -> dict:
    """Classe et élève visés : 400 hors du périmètre de l'auteur."""
    if classroom_id is None:
        if not is_direction(user):
            raise ValidationError({"classroom": ["Choisissez une de vos classes."]})
        if student_id is not None:
            raise ValidationError({"classroom": ["Choisissez la classe de l'élève."]})
        return {"classroom": None, "student": None}
    classroom: Classroom | None = (
        classrooms_visible_to(user, school)
        .filter(pk=classroom_id, academic_year__is_active=True)
        .first()
    )
    if classroom is None:
        raise ValidationError({"classroom": ["Classe introuvable."]})
    student: Student | None = None
    if student_id is not None:
        enrollment = (
            current_enrollments(school)
            .filter(classroom=classroom, student=student_id)
            .select_related("student")
            .first()
        )
        if enrollment is None:
            raise ValidationError({"student": ["Cet élève n'est pas dans cette classe."]})
        student = enrollment.student
    return {"classroom": classroom, "student": student}


def _is_expired(notice: SchoolNotice) -> bool:
    return notice.visible_until is not None and notice.visible_until < school_today(notice.school)


def _announce(notice: SchoolNotice) -> None:
    """Notifie les destinataires actuels et oublie ceux qui ne le sont plus."""
    forget_notice(notice, keep=Audience(notice.school).of(notice))
    if not _is_expired(notice):
        notify_notice_published(notice)


@transaction.atomic
def create_notice(user: User, school: School, data: dict, request) -> SchoolNotice:
    ensure_feature(school, "parent_messages")
    if data["visible_until"] and data["visible_until"] < school_today(school):
        raise ValidationError({"visible_until": ["Cette date est déjà passée."]})
    published = is_direction(user)
    notice = SchoolNotice.objects.create(
        school=school,
        author=user,
        from_direction=published,
        message=data["message"],
        visible_until=data["visible_until"],
        status=NoticeStatus.PUBLISHED if published else NoticeStatus.PENDING,
        published_at=timezone.now() if published else None,
        **_target(user, school, data["classroom"], data["student"]),
    )
    if published:
        _announce(notice)
    _audit(request, "create_school_notice", notice)
    return notice


def _lock(notice: SchoolNotice) -> SchoolNotice:
    """Relu sous verrou ; 404 s'il vient d'être supprimé."""
    notices = SchoolNotice.objects.select_for_update(of=("self",))
    notice = notices.select_related("school").filter(pk=notice.pk).first()
    if notice is None:
        raise NotFound("Mot introuvable.")
    return notice


def _lock_editable(user: User, notice: SchoolNotice) -> SchoolNotice:
    notice = _lock(notice)
    if notice.status == NoticeStatus.PUBLISHED and not is_direction(user):
        raise BusinessError(
            "Ce mot est publié : seule la direction peut le changer.",
            code="notice_already_published",
        )
    return notice


@transaction.atomic
def update_notice(user: User, notice: SchoolNotice, data: dict, request) -> SchoolNotice:
    notice = _lock_editable(user, notice)
    classroom_id = data.get("classroom", notice.classroom_id)
    student_id = data.get("student", notice.student_id)
    # Une classe inchangée reste valable, même si l'année a été clôturée depuis.
    if (classroom_id, student_id) != (notice.classroom_id, notice.student_id):
        target = _target(user, notice.school, classroom_id, student_id)
        notice.classroom, notice.student = target["classroom"], target["student"]
    notice.message = data.get("message", notice.message)
    notice.visible_until = data.get("visible_until", notice.visible_until)
    if not is_direction(user):
        # Un mot refusé puis corrigé repasse par la validation.
        notice.status, notice.rejection_reason = NoticeStatus.PENDING, ""
    notice.save()
    if notice.status == NoticeStatus.PUBLISHED:
        _announce(notice)
    _audit(request, "update_school_notice", notice)
    return notice


@transaction.atomic
def delete_notice(user: User, notice: SchoolNotice, request) -> None:
    notice = _lock_editable(user, notice)
    forget_notice(notice)
    _audit(request, "delete_school_notice", notice)
    notice.delete()


def _lock_for_review(notice: SchoolNotice, read_version: datetime) -> SchoolNotice:
    """La direction ne décide que du texte qu'elle a lu."""
    notice = _lock(notice)
    if notice.status == NoticeStatus.PUBLISHED or notice.updated_at != read_version:
        raise BusinessError(
            "Ce mot a changé entre-temps. Relisez-le avant de décider.", code="notice_changed"
        )
    return notice


@transaction.atomic
def publish_notice(notice: SchoolNotice, read_version: datetime, request) -> SchoolNotice:
    notice = _lock_for_review(notice, read_version)
    ensure_feature(notice.school, "parent_messages")
    if _is_expired(notice):
        raise BusinessError(
            "Le dernier jour d'affichage est passé. Changez la date avant de publier.",
            code="notice_expired",
            status_code=400,
        )
    notice.status, notice.rejection_reason = NoticeStatus.PUBLISHED, ""
    notice.published_at = timezone.now()
    notice.save()
    _announce(notice)
    _audit(request, "publish_school_notice", notice)
    return notice


@transaction.atomic
def reject_notice(
    notice: SchoolNotice, read_version: datetime, reason: str, request
) -> SchoolNotice:
    notice = _lock_for_review(notice, read_version)
    notice.status, notice.rejection_reason = NoticeStatus.REJECTED, reason
    notice.save()
    _audit(request, "reject_school_notice", notice)
    return notice
