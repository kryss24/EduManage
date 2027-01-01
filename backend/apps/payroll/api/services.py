"""Décisions de la direction : valider, rejeter, corriger, retenir."""

from __future__ import annotations

from datetime import date

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import NotFound, ValidationError

from apps.academics.api.services.enrollments import lock_school
from apps.academics.models import Teacher
from apps.academics.models.teaching import ContractType
from apps.accounts.models import User
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.finance.models import Payment, SalaryPayment
from apps.finance.money import format_amount
from apps.finance.months import format_month
from apps.payroll.hours import record_month
from apps.payroll.lessons import Payroll, payroll_of
from apps.payroll.models import (
    Deduction,
    HourCorrection,
    HourStatus,
    LineKind,
    SalaryLine,
    TeachingHour,
)
from apps.tenants.models import School
from apps.tenants.plans import ensure_feature

PAID = "Ce cours a déjà été payé : il se corrige avec le prochain salaire."


def _audit(request, action: str, item, metadata: dict) -> None:
    """Sans montant ni motif : un salaire ne se lit que sur le versement."""
    record_audit(
        request,
        action=action,
        entity_type=type(item).__name__,
        entity_id=item.pk,
        metadata=metadata,
        school=item.school,
    )


def open_payroll(school: School, month: date) -> Payroll:
    """Refuse une offre sans paie à l'heure, ou un mois sans pointage."""
    ensure_feature(school, "hourly_pay")
    payroll = payroll_of(school, month)
    if not payroll.is_active:
        raise BusinessError(
            "Le pointage des enseignants n'était pas en route ce mois-là.",
            code="check_in_disabled",
        )
    return payroll


def _begin_decision(school: School, request) -> None:
    """Seule la direction de l'école décide. Le verrou met les paiements en attente."""
    ensure_feature(school, "hourly_pay")
    if request.user.role != User.Role.SCHOOL_ADMIN:
        raise BusinessError(
            "Seule la direction de l'école peut décider.", code="direction_only", status_code=403
        )
    lock_school(school)


def find_teacher(school: School, pk) -> Teacher:
    teacher = Teacher.objects.filter(school=school, pk=pk).first()
    if teacher is None:
        raise NotFound("Enseignant introuvable.")
    return teacher


@transaction.atomic
def decide_hours(school: School, data: dict, request) -> None:
    """Toutes les heures demandées, ou aucune. `PENDING` : revenir sur la décision."""
    _begin_decision(school, request)
    wanted, status = set(data["hours"]), data["status"]
    hours = list(TeachingHour.objects.filter(school=school, pk__in=wanted))
    if len(hours) != len(wanted):
        raise NotFound("Cours introuvable.")
    if any(hour.salary_id for hour in hours):
        raise BusinessError(PAID, code="hour_already_paid")
    decided = status != HourStatus.PENDING
    for hour in hours:
        hour.status = status
        hour.reason = data["reason"] if status == HourStatus.REJECTED else ""
        hour.decided_by = request.user if decided else None
        hour.decided_at = timezone.now() if decided else None
        hour.save()
        _audit(request, "decide_teaching_hour", hour, {"status": status})
    if not decided:
        # Le pointage et l'appel redonnent à chaque cours son état.
        for teacher, month in {(h.teacher, h.date.replace(day=1)) for h in hours}:
            record_month(payroll_of(school, month), teacher)


def _paid_rate(hour: TeachingHour) -> int:
    """Le taux du versement ; à défaut (aucune heure comptée), celui d'aujourd'hui."""
    line = SalaryLine.objects.filter(
        payment=hour.salary, kind__in=[LineKind.HOURS, LineKind.LATE_HOURS]
    ).first()
    rate = line.rate if line else hour.teacher.hourly_rate
    if not rate:
        raise BusinessError("Cet enseignant n'a pas de taux horaire.", code="no_hourly_rate")
    return rate


def _locked_hour(school: School, pk) -> TeachingHour:
    return (
        TeachingHour.objects.filter(school=school)
        .select_related("teacher", "salary", "correction")
        .get(pk=pk)
    )


@transaction.atomic
def correct_hour(school: School, pk, reason: str, request) -> None:
    """Une heure payée à tort est retirée du prochain salaire ; une heure oubliée, ajoutée."""
    _begin_decision(school, request)
    hour = _locked_hour(school, pk)
    if hour.salary_id is None:
        raise BusinessError("Ce cours n'est pas encore payé : changez-le.", code="hour_not_paid")
    if hasattr(hour, "correction"):
        raise BusinessError("Ce cours est déjà corrigé.", code="already_corrected")
    was_paid = hour.status == HourStatus.VALIDATED
    HourCorrection.objects.create(
        school=school,
        hour=hour,
        minutes=-hour.minutes if was_paid else hour.minutes,
        rate=_paid_rate(hour),
        reason=reason,
        created_by=request.user,
    )
    _audit(request, "correct_teaching_hour", hour, {"added": not was_paid})


@transaction.atomic
def cancel_correction(school: School, pk, request) -> None:
    _begin_decision(school, request)
    hour = _locked_hour(school, pk)
    if not hasattr(hour, "correction"):
        raise BusinessError("Ce cours n'a pas de correction.", code="not_corrected")
    if hour.correction.salary_id:
        raise BusinessError("Cette correction a déjà été payée.", code="hour_already_paid")
    hour.correction.delete()
    _audit(request, "cancel_hour_correction", hour, {})


@transaction.atomic
def decide_deduction(school: School, pk, data: dict, request) -> Teacher:
    _begin_decision(school, request)
    teacher, month, amount = find_teacher(school, pk), data["month"], data["amount"]
    if not open_payroll(school, month).settings.suggest_deductions:
        raise BusinessError(
            "Les retenues ne sont pas activées dans les paramètres.", code="deductions_disabled"
        )
    if teacher.contract_type != ContractType.PERMANENT or not teacher.monthly_salary:
        raise BusinessError(
            "Une retenue demande un enseignant à salaire mensuel.", code="no_monthly_salary"
        )
    if amount >= teacher.monthly_salary:
        limit = format_amount(teacher.monthly_salary)
        raise ValidationError({"amount": [f"La retenue doit rester sous le salaire ({limit})."]})
    paid = SalaryPayment.objects.filter(teacher=teacher, month=month, status=Payment.Status.VALID)
    if paid.exists():
        raise BusinessError("Le salaire de ce mois est déjà payé.", code="salary_already_paid")
    decision, _ = Deduction.objects.update_or_create(
        teacher=teacher,
        month=month,
        defaults={
            "school": school,
            "amount": amount,
            "reason": data["reason"],
            "decided_by": request.user,
        },
    )
    _audit(
        request,
        "decide_deduction",
        decision,
        {"teacher": str(teacher.pk), "month": format_month(month), "applied": amount > 0},
    )
    return teacher
