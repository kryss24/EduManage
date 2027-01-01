"""Encaissement et annulation d'un paiement."""

from __future__ import annotations

import datetime
import uuid

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework.exceptions import NotFound, ValidationError

from apps.academics.models import AcademicYear, Classroom, Enrollment, Student
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.core.idempotency import key_reused
from apps.finance.models import FeeConfig, FeeInstallment, Payment
from apps.finance.money import format_amount
from apps.finance.receipts import issue_receipt
from apps.finance.signals import payment_cancelled, payment_recorded
from apps.tenants.models import School
from apps.tenants.school_settings import get_school_settings


def _audit(request, action: str, payment: Payment, metadata: dict | None = None) -> None:
    record_audit(
        request,
        action=action,
        entity_type="Payment",
        entity_id=payment.id,
        metadata={
            "receipt": payment.receipt.number,
            "student": str(payment.student_id),
            "installment": str(payment.installment_id),
            "amount": payment.amount,
            **(metadata or {}),
        },
        school=payment.school,
    )


def _lock_year(classroom: Classroom) -> None:
    """Une année archivée reste payable : seul son contenu scolaire est figé."""
    AcademicYear.objects.select_for_update(no_key=True).get(pk=classroom.academic_year_id)


def _check_enrolled(student: Student, classroom: Classroom) -> None:
    enrollment = Enrollment.objects.filter(
        student=student, academic_year=classroom.academic_year_id
    ).first()
    if enrollment is not None and enrollment.classroom_id == classroom.id:
        return
    if enrollment is not None:
        if not FeeConfig.objects.filter(classroom=enrollment.classroom_id).exists():
            raise BusinessError(
                "La classe de cet élève n'a pas de pension configurée.", code="fee_config_missing"
            )
    raise ValidationError(
        {"student": ["Cet élève n'est pas inscrit dans la classe de cette tranche."]}
    )


def _check_amount(student: Student, installment: FeeInstallment, amount: int) -> None:
    """Le cumul des paiements valides ne dépasse jamais la tranche (FIN-02)."""
    paid = Payment.objects.filter(
        student=student, installment=installment, status=Payment.Status.VALID
    ).aggregate(total=Sum("amount"))["total"]
    remaining = installment.amount - (paid or 0)
    if remaining <= 0:
        raise BusinessError(
            "Cette tranche est déjà entièrement payée.", code="installment_already_paid"
        )
    if amount > remaining:
        raise ValidationError(
            {
                "amount": [
                    f"Le montant dépasse le reste à payer sur cette tranche "
                    f"({format_amount(remaining)})."
                ]
            }
        )


def create_payment(*, paid_at: datetime.datetime, **fields) -> Payment:
    """Paiement et reçu, sans contrôle métier : réservé aux services et à la démonstration."""
    payment = Payment.objects.create(paid_at=paid_at, **fields)
    issue_receipt(payment)
    return payment


@transaction.atomic
def record_payment(school: School, data: dict, key: uuid.UUID, request) -> Payment:
    student = Student.objects.for_school(school).filter(pk=data["student"]).first()
    if student is None:
        raise NotFound("Élève introuvable.")
    installments = FeeInstallment.objects.for_school(school).filter(pk=data["installment"])
    found = installments.select_related("fee_config__classroom").first()
    if found is None:
        raise NotFound("Tranche introuvable.")
    classroom = found.fee_config.classroom
    _lock_year(classroom)
    # Relue sous verrou : deux paiements simultanés passent l'un après l'autre.
    installment = installments.select_for_update(no_key=True).first()
    if installment is None:
        raise NotFound("Tranche introuvable.")

    _check_enrolled(student, classroom)
    if data["payment_method"] not in get_school_settings(school).accepted_payment_methods:
        raise ValidationError(
            {"payment_method": ["Ce mode de paiement n'est pas accepté par l'école."]}
        )
    # Clé déjà utilisée, mais dont la réponse n'est plus conservée.
    if Payment.objects.filter(cashier=request.user, idempotency_key=key).exists():
        raise key_reused()
    _check_amount(student, installment, data["amount"])
    payment = create_payment(
        paid_at=timezone.now(),
        school=school,
        student=student,
        installment=installment,
        amount=data["amount"],
        payment_method=data["payment_method"],
        note=data["note"],
        cashier=request.user,
        idempotency_key=key,
    )
    _audit(request, "record_payment", payment, {"method": payment.payment_method})
    # `robust` : un abonné en échec n'annule pas un encaissement déjà enregistré.
    transaction.on_commit(lambda: payment_recorded.send_robust(Payment, payment=payment))
    return payment


@transaction.atomic
def cancel_payment(payment: Payment, reason: str, request) -> None:
    """Annule définitivement : le paiement et son reçu restent visibles."""
    _lock_year(payment.installment.fee_config.classroom)
    payment = (
        Payment.objects.select_for_update(of=("self",))
        .select_related("school", "receipt")
        .get(pk=payment.pk)
    )
    if payment.status == Payment.Status.CANCELLED:
        raise BusinessError("Ce paiement est déjà annulé.", code="payment_already_cancelled")
    payment.status = Payment.Status.CANCELLED
    payment.cancelled_at = timezone.now()
    payment.cancelled_by = request.user
    payment.cancel_reason = reason
    payment.save()
    _audit(request, "cancel_payment", payment)
    transaction.on_commit(lambda: payment_cancelled.send_robust(Payment, payment=payment))
