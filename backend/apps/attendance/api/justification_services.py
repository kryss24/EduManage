"""Motifs d'absence : la direction les écrit ou répond à ceux des parents."""

from __future__ import annotations

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.academics.api.services.enrollments import lock_school
from apps.academics.models import Student
from apps.attendance.models import Absence, Justification
from apps.attendance.proofs import read_proof, save_proof
from apps.attendance.signals import justification_changed
from apps.communications.notifications import notify_justification_decided
from apps.core.exceptions import BusinessError
from apps.tenants.plans import ensure_feature

from .services import audit

Status = Justification.Status


def _absences_between(student: Student, start, end):
    return Absence.objects.filter(student=student, roll_call__date__range=(start, end))


def _announce(justification: Justification) -> None:
    transaction.on_commit(
        lambda: justification_changed.send_robust(Justification, justification=justification)
    )


def _create(student: Student, data: dict, request, **fields) -> Justification:
    start, end = data["start_date"], data["end_date"]
    if not _absences_between(student, start, end).exists():
        raise ValidationError(
            {"start_date": ["Aucune absence ni aucun retard n'est noté à ces dates."]}
        )
    upload = data.get("proof")
    proof = read_proof(upload) if upload else None
    justification = Justification.objects.create(
        school=student.school,
        student=student,
        start_date=start,
        end_date=end,
        reason=data["reason"],
        created_by=request.user,
        **fields,
    )
    if proof:
        save_proof(justification, proof)
    # Sans le motif : il peut parler de la santé de l'élève.
    metadata = {"student": str(student.pk), "from": str(start), "to": str(end)}
    audit(request, "create_justification", justification, metadata)
    _announce(justification)
    return justification


@transaction.atomic
def justify(student: Student, data: dict, request) -> Justification:
    """Écrite par la direction : acceptée tout de suite."""
    lock_school(student.school)
    return _create(
        student,
        data,
        request,
        status=Status.ACCEPTED,
        decided_by=request.user,
        decided_at=timezone.now(),
    )


@transaction.atomic
def propose(student: Student, data: dict, request) -> Justification:
    """Proposée par un parent : l'école accepte ou refuse."""
    ensure_feature(student.school, "parent_messages")
    lock_school(student.school)
    waiting = Justification.objects.filter(
        student=student,
        status=Status.PENDING,
        start_date__lte=data["end_date"],
        end_date__gte=data["start_date"],
    )
    if waiting.exists():
        raise BusinessError(
            "Un motif attend déjà la réponse de l'école pour ces dates.",
            code="justification_pending",
        )
    return _create(student, data, request, from_parent=True)


@transaction.atomic
def decide(justification: Justification, data: dict, request) -> Justification:
    """La direction peut revenir sur sa décision ; un bulletin publié ne change pas."""
    lock_school(justification.school)
    justification = Justification.objects.select_related("school", "student").get(
        pk=justification.pk
    )
    status = Status.ACCEPTED if data["accepted"] else Status.REFUSED
    if justification.status == status:
        raise BusinessError("Cette décision est déjà prise.", code="already_decided")
    old, justification.status = justification.status, status
    justification.answer = data.get("answer", "")
    justification.decided_by, justification.decided_at = request.user, timezone.now()
    justification.save()
    audit(request, "decide_justification", justification, {"old": old, "new": status})
    if justification.from_parent:
        notify_justification_decided(justification)
    _announce(justification)
    return justification
