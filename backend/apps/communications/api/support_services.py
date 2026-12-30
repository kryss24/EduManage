"""Demandes d'assistance : un échange, clos quand le parent et l'école sont satisfaits."""

from __future__ import annotations

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.accounts.models import User
from apps.communications.children import get_child_student, parent_schools
from apps.communications.models import SupportMessage, SupportRequest
from apps.communications.notifications import (
    notify_support_answered,
    notify_support_resolved_by_school,
)
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.tenants.models import School
from apps.tenants.plans import ensure_feature
from apps.tenants.school_settings import get_school_settings

Status = SupportRequest.Status


def _audit(request, action: str, support: SupportRequest) -> None:
    """Sans le texte : le journal ne garde pas ce qui a été écrit."""
    record_audit(
        request,
        action=action,
        entity_type="SupportRequest",
        entity_id=support.id,
        metadata={"student": str(support.student_id) if support.student_id else None},
        school=support.school,
    )


def ensure_parents_can_write(school) -> None:
    ensure_feature(school, "parent_messages")
    if not get_school_settings(school).parents_can_write:
        raise BusinessError(
            "L'école ne reçoit pas de messages dans l'application.",
            code="parent_messages_disabled",
            status_code=403,
        )


def add_message(support: SupportRequest, author: User, body: str, *, from_school: bool):
    return SupportMessage.objects.create(
        school=support.school, request=support, author=author, from_school=from_school, body=body
    )


def _addressed_school(user: User, school_id) -> School:
    """École visée par une demande qui ne porte sur aucun élève."""
    schools = parent_schools(user)
    if school_id is None:
        if len(schools) > 1:
            raise ValidationError({"school": ["Choisissez l'école à qui vous écrivez."]})
        return schools[0]
    school = next((item for item in schools if item.pk == school_id), None)
    if school is None:
        raise ValidationError({"school": ["École introuvable."]})
    return school


@transaction.atomic
def create_support_request(user: User, data: dict, request) -> SupportRequest:
    student = get_child_student(user, data["student"]) if data["student"] else None
    school = student.school if student else _addressed_school(user, data["school"])
    ensure_parents_can_write(school)
    support = SupportRequest.objects.create(
        school=school, parent=user, student=student, subject=data["subject"]
    )
    add_message(support, user, data["description"], from_school=False)
    _audit(request, "create_support_request", support)
    return support


def _locked(support: SupportRequest) -> SupportRequest:
    support = (
        SupportRequest.objects.select_for_update(of=("self",))
        .select_related("school", "parent", "student")
        .get(pk=support.pk)
    )
    if support.status == Status.RESOLVED:
        raise BusinessError(
            "Cette demande est réglée. Écrivez une nouvelle demande pour continuer.",
            code="support_request_resolved",
        )
    return support


def _pass_turn(support: SupportRequest, *, from_school: bool) -> None:
    """Clôt l'échange si les deux sont satisfaits, sinon donne la main à l'autre."""
    if support.parent_satisfied_at and support.school_satisfied_at:
        support.status = Status.RESOLVED
    else:
        support.status = Status.WAITING_PARENT if from_school else Status.WAITING_SCHOOL
    support.save()


@transaction.atomic
def write_message(
    support: SupportRequest, data: dict, request, *, from_school: bool
) -> SupportRequest:
    support = _locked(support)
    message = add_message(support, request.user, data["body"], from_school=from_school)
    # Un message rouvre la discussion : seul l'accord donné avec lui est gardé.
    agreed_at = timezone.now() if data["resolved"] else None
    support.school_satisfied_at = agreed_at if from_school else None
    support.parent_satisfied_at = None if from_school else agreed_at
    _pass_turn(support, from_school=from_school)
    if from_school:
        notify_support_answered(message)
    _audit(request, "write_support_message", support)
    return support


@transaction.atomic
def mark_resolved(support: SupportRequest, request, *, from_school: bool) -> SupportRequest:
    """Accord d'une des deux parties ; le redonner ne change rien."""
    support = _locked(support)
    field = "school_satisfied_at" if from_school else "parent_satisfied_at"
    if getattr(support, field):
        return support
    setattr(support, field, timezone.now())
    _pass_turn(support, from_school=from_school)
    if from_school and support.status != Status.RESOLVED:
        notify_support_resolved_by_school(support)
    _audit(request, "resolve_support_request", support)
    return support
