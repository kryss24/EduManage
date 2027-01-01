"""Paiement et annulation d'un salaire."""

from __future__ import annotations

import datetime
import uuid

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import NotFound, ValidationError

from apps.academics.api.services.assignments import INACTIVE_TEACHER
from apps.academics.api.services.context import school_today, school_zone
from apps.academics.api.services.enrollments import lock_school
from apps.academics.models import Teacher
from apps.accounts.models import User
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.core.idempotency import key_reused
from apps.finance.models import Payment, SalaryCounter, SalaryPayment
from apps.finance.money import format_amount
from apps.finance.months import add_months, format_month, month_label
from apps.finance.receipts import next_number
from apps.payroll.hours import record_month
from apps.payroll.lessons import payroll_of
from apps.payroll.payslip import Payslip, agreed_amount, payslip, release, settle
from apps.tenants.models import School

# Garde-fous contre une faute de frappe.
MAX_SALARY_MULTIPLE = 2  # un mois double (13e mois) reste possible
MAX_WITHOUT_SALARY = 2_000_000
MONTHS_BACK, MONTHS_AHEAD = 12, 1


def _audit(request, action: str, payment: SalaryPayment) -> None:
    """Le montant n'est pas noté : un salaire ne se lit que sur le paiement."""
    record_audit(
        request,
        action=action,
        entity_type="SalaryPayment",
        entity_id=payment.id,
        metadata={
            "reference": payment.reference,
            "teacher": str(payment.teacher_id),
            "month": format_month(payment.month),
        },
        school=payment.school,
    )


def _check_month(school: School, month: datetime.date) -> None:
    current = school_today(school).replace(day=1)
    first, last = add_months(current, -MONTHS_BACK), add_months(current, MONTHS_AHEAD)
    if not first <= month <= last:
        raise ValidationError(
            {"month": [f"Choisissez un mois entre {month_label(first)} et {month_label(last)}."]}
        )


def _plausible_amount(teacher: Teacher, amount: int | None) -> int:
    """Montant saisi, à défaut le salaire mensuel de l'enseignant."""
    salary = teacher.monthly_salary
    amount = amount or salary
    if not amount:
        raise ValidationError(
            {"amount": ["Cet enseignant n'a pas de salaire mensuel : précisez le montant."]}
        )
    limit = salary * MAX_SALARY_MULTIPLE if salary else MAX_WITHOUT_SALARY
    if amount > limit:
        raise ValidationError(
            {
                "amount": [
                    f"Ce montant paraît trop élevé (maximum {format_amount(limit)}). "
                    "Vérifiez-le, ou corrigez le salaire mensuel de l'enseignant."
                ]
            }
        )
    return amount


def create_salary(*, paid_at: datetime.datetime, school: School, **fields) -> SalaryPayment:
    """Paiement numéroté, sans contrôle métier : réservé aux services et à la démonstration."""
    year = paid_at.astimezone(school_zone(school)).year
    reference = next_number(SalaryCounter, "SAL", school, year)
    return SalaryPayment.objects.create(
        school=school, reference=reference, paid_at=paid_at, **fields
    )


def _payslip(school: School, teacher: Teacher, month: datetime.date) -> Payslip:
    payroll = payroll_of(school, month)
    record_month(payroll, teacher)
    return payslip(payroll, teacher)


@transaction.atomic
def record_salary(school: School, data: dict, key: uuid.UUID, request) -> SalaryPayment:
    # Le même verrou protège la désactivation et la suppression d'un enseignant.
    lock_school(school)
    teacher = Teacher.objects.for_school(school).filter(pk=data["teacher"]).first()
    if teacher is None:
        raise NotFound("Enseignant introuvable.")
    if not teacher.is_active:
        raise ValidationError({"teacher": [INACTIVE_TEACHER]})
    if request.user.role == User.Role.CASHIER and teacher.user_id == request.user.pk:
        raise BusinessError(
            "Vous ne pouvez pas enregistrer votre propre salaire : demandez à la direction.",
            code="own_salary",
            status_code=403,
        )
    # Clé déjà utilisée, mais dont la réponse n'est plus conservée.
    if SalaryPayment.objects.filter(paid_by=request.user, idempotency_key=key).exists():
        raise key_reused()
    month = data["month"]
    _check_month(school, month)
    if teacher.salary_payments.filter(month=month, status=Payment.Status.VALID).exists():
        raise BusinessError(
            f"Le salaire de {teacher.first_name} {teacher.last_name} pour "
            f"{month_label(month)} a déjà été payé.",
            code="salary_already_paid",
        )
    slip = _payslip(school, teacher, month)
    amount = agreed_amount(slip, data.get("amount"))
    payment = create_salary(
        paid_at=timezone.now(),
        school=school,
        teacher=teacher,
        month=month,
        amount=amount if slip.is_hourly else _plausible_amount(teacher, amount),
        payment_method=data["payment_method"],
        note=data["note"],
        paid_by=request.user,
        idempotency_key=key,
    )
    settle(slip, payment)
    _audit(request, "record_salary", payment)
    return payment


@transaction.atomic
def cancel_salary(payment: SalaryPayment, reason: str, request) -> None:
    """Annule définitivement ; le mois peut ensuite être payé de nouveau."""
    lock_school(payment.school)
    payment.refresh_from_db()
    if payment.status == Payment.Status.CANCELLED:
        raise BusinessError("Ce paiement est déjà annulé.", code="payment_already_cancelled")
    release(payment)
    payment.status = Payment.Status.CANCELLED
    payment.cancelled_at = timezone.now()
    payment.cancelled_by = request.user
    payment.cancel_reason = reason
    payment.save()
    _audit(request, "cancel_salary", payment)
