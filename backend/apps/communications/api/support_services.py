"""Demandes d'assistance : création par le parent, réponse de l'école."""

from __future__ import annotations

from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.communications.children import get_child_student
from apps.communications.models import SupportRequest
from apps.communications.notifications import notify_support_answered
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.tenants.school_settings import get_school_settings

Status = SupportRequest.Status


def _audit(request, action: str, support: SupportRequest) -> None:
    """Sans le texte : le journal ne garde pas ce que le parent a écrit."""
    record_audit(
        request,
        action=action,
        entity_type="SupportRequest",
        entity_id=support.id,
        metadata={"student": str(support.student_id) if support.student_id else None},
        school=support.school,
    )


def ensure_parents_can_write(school) -> None:
    if not get_school_settings(school).parents_can_write:
        raise BusinessError(
            "L'école ne reçoit pas de messages dans l'application.",
            code="parent_messages_disabled",
            status_code=403,
        )


@transaction.atomic
def create_support_request(user: User, data: dict, request) -> SupportRequest:
    student = get_child_student(user, data["student"]) if data["student"] else None
    support = SupportRequest.objects.create(
        school=user.school,
        parent=user,
        student=student,
        subject=data["subject"],
        description=data["description"],
    )
    _audit(request, "create_support_request", support)
    return support


def _locked(support: SupportRequest) -> SupportRequest:
    support = (
        SupportRequest.objects.select_for_update(of=("self",))
        .select_related("school", "parent", "student")
        .get(pk=support.pk)
    )
    if support.status == Status.CLOSED:
        raise BusinessError("Cette demande est fermée.", code="support_request_closed")
    return support


@transaction.atomic
def reply_to_support_request(support: SupportRequest, reply: str, request) -> SupportRequest:
    support = _locked(support)
    if support.status == Status.ANSWERED:
        raise BusinessError(
            "Cette demande a déjà reçu une réponse.", code="support_request_already_answered"
        )
    support.status = Status.ANSWERED
    support.school_reply = reply
    support.replied_by = request.user
    support.replied_at = timezone.now()
    support.save()
    notify_support_answered(support)
    _audit(request, "reply_support_request", support)
    return support


@transaction.atomic
def close_support_request(support: SupportRequest, request) -> SupportRequest:
    support = _locked(support)
    support.status = Status.CLOSED
    support.save()
    _audit(request, "close_support_request", support)
    return support
