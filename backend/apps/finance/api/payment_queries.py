"""Paiements visibles, situation des élèves et synthèse des encaissements."""

from __future__ import annotations

import datetime
from dataclasses import dataclass, replace

from django.db.models import Count, Q, Sum
from rest_framework.exceptions import NotFound

from apps.academics.api.services.context import school_midnight, school_today
from apps.academics.models import AcademicYear, Classroom, Enrollment, Student, StudentGuardian
from apps.academics.visibility import parent_enrollments
from apps.accounts.models import User
from apps.accounts.scoping import students_visible_to
from apps.finance.dues import OVERDUE, installment_status, overall_status
from apps.finance.models import FeeConfig, Payment, SalaryPayment
from apps.finance.recovery import compute_recovery
from apps.tenants.models import School
from apps.tenants.school_settings import get_school_settings


def school_payments(school: School):
    """Paiements de l'école, prêts pour le serializer."""
    return Payment.objects.for_school(school).select_related(
        "school",
        "student",
        "installment__fee_config__classroom",
        "installment__fee_config__academic_year",
        "receipt",
        "cashier",
        "cancelled_by",
    )


def payments_visible_to(user: User, school: School):
    """Le personnel voit tout, un parent les paiements de ses enfants."""
    payments = school_payments(school)
    if user.role == User.Role.PARENT:
        return payments.filter(student__in=students_visible_to(user, school))
    return payments


def is_reserved_to_direction(user: User, school: School, student_id) -> bool:
    """Personne n'encaisse à la caisse pour son propre enfant : la direction le fait."""
    return (
        user.role == User.Role.CASHIER
        and StudentGuardian.objects.filter(
            school=school, student=student_id, guardian__user=user
        ).exists()
    )


def school_years(school: School) -> list[AcademicYear]:
    return list(AcademicYear.objects.for_school(school).order_by("-start_date"))


def select_year(years: list[AcademicYear], year_id=None) -> AcademicYear | None:
    """Année demandée (404 si inconnue) ; à défaut l'active, sinon la plus récente."""
    if year_id is None:
        return next((year for year in years if year.is_active), years[0] if years else None)
    year = next((year for year in years if year.id == year_id), None)
    if year is None:
        raise NotFound("Année scolaire introuvable.")
    return year


def year_classrooms(year: AcademicYear | None) -> list[Classroom]:
    if year is None:
        return []
    classrooms = Classroom.objects.filter(academic_year=year).select_related("level")
    return list(classrooms.order_by("level__order", "name"))


def check_classroom(classrooms: list[Classroom], classroom_id) -> None:
    if classroom_id and all(classroom.id != classroom_id for classroom in classrooms):
        raise NotFound("Classe introuvable.")


@dataclass
class Account:
    """Situation d'un élève pour une année."""

    student: Student
    classroom: Classroom
    has_fee_config: bool
    installments: list[dict]
    total_due: int
    total_paid: int
    overall_status: str

    @property
    def total_remaining(self) -> int:
        return self.total_due - self.total_paid

    @property
    def overdue_installments(self) -> list[dict]:
        return [item for item in self.installments if item["status"] == OVERDUE]

    @property
    def overdue_amount(self) -> int:
        return sum(item["remaining_amount"] for item in self.overdue_installments)


def _paid_by_installment(year: AcademicYear, student_ids=None) -> dict:
    payments = Payment.objects.filter(
        installment__fee_config__academic_year=year, status=Payment.Status.VALID
    )
    if student_ids is not None:
        payments = payments.filter(student__in=student_ids)
    rows = payments.order_by().values_list("student_id", "installment_id").annotate(Sum("amount"))
    return {(student_id, item_id): total for student_id, item_id, total in rows}


def _account(enrollment, config: FeeConfig | None, paid: dict, today, grace: int) -> Account:
    installments = []
    for item in config.installments.all() if config else []:
        amount_paid = paid.get((enrollment.student_id, item.id), 0)
        installments.append(
            {
                "id": item.id,
                "order": item.order,
                "label": item.label,
                "due_date": item.due_date,
                "amount": item.amount,
                "paid_amount": amount_paid,
                "remaining_amount": item.amount - amount_paid,
                "status": installment_status(item.amount, amount_paid, item.due_date, today, grace),
            }
        )
    total_paid = sum(item["paid_amount"] for item in installments)
    return Account(
        student=enrollment.student,
        classroom=enrollment.classroom,
        has_fee_config=config is not None,
        installments=installments,
        total_due=sum(item["amount"] for item in installments),
        total_paid=total_paid,
        overall_status=overall_status([item["status"] for item in installments], total_paid),
    )


def student_accounts(
    school: School, year: AcademicYear | None, classroom_id=None, student_id=None, search=""
) -> list[Account]:
    """Situation des élèves inscrits, par ordre alphabétique, en quatre requêtes."""
    if year is None:
        return []
    enrollments = Enrollment.objects.filter(academic_year=year).select_related(
        "student", "classroom"
    )
    if classroom_id:
        enrollments = enrollments.filter(classroom=classroom_id)
    if student_id:
        enrollments = enrollments.filter(student=student_id)
    for term in search.split():
        enrollments = enrollments.filter(
            Q(student__last_name__icontains=term)
            | Q(student__first_name__icontains=term)
            | Q(student__matricule__icontains=term)
        )
    enrollments = enrollments.order_by("student__last_name", "student__first_name", "student_id")
    configs = {
        config.classroom_id: config
        for config in FeeConfig.objects.filter(academic_year=year).prefetch_related("installments")
    }
    paid = _paid_by_installment(year, [student_id] if student_id else None)
    today, grace = school_today(school), get_school_settings(school).overdue_grace_days
    return [
        _account(enrollment, configs.get(enrollment.classroom_id), paid, today, grace)
        for enrollment in enrollments
    ]


def accounts_for_parent(accounts: list[Account], student, year) -> list[Account]:
    """Ni année à venir, ni impayé que l'école ne réclame plus."""
    if not parent_enrollments().filter(student=student, academic_year=year).exists():
        return []
    if not year.hides_debts:
        return accounts
    return [replace(account, installments=[], total_due=account.total_paid) for account in accounts]


def _total_since(payments, school: School, day: datetime.date) -> int:
    since = school_midnight(school, day)
    total = payments.filter(paid_at__gte=since).aggregate(total=Sum("amount"))["total"]
    return total or 0


def collected_today(school: School) -> int:
    """Caisse du jour, toutes années réunies."""
    valid = Payment.objects.for_school(school).filter(status=Payment.Status.VALID)
    return _total_since(valid, school, school_today(school))


def financial_summary(school: School, year_id=None, classroom_id=None) -> dict:
    """Encaissements, salaires du mois et recouvrement."""
    years = school_years(school)
    year = select_year(years, year_id)
    classrooms = year_classrooms(year)
    check_classroom(classrooms, classroom_id)
    recovery = compute_recovery(student_accounts(school, year, classroom_id))

    # La caisse du jour réunit toutes les années, sauf si l'on en demande une.
    payments = Payment.objects.for_school(school)
    if year_id:
        payments = payments.filter(installment__fee_config__academic_year=year)
    if classroom_id:
        payments = payments.filter(installment__fee_config__classroom=classroom_id)
    valid = payments.filter(status=Payment.Status.VALID)
    counts = payments.filter(installment__fee_config__academic_year=year).aggregate(
        valid=Count("id", filter=Q(status=Payment.Status.VALID)),
        cancelled=Count("id", filter=Q(status=Payment.Status.CANCELLED)),
    )
    salaries = SalaryPayment.objects.for_school(school).filter(status=Payment.Status.VALID)
    today = school_today(school)
    month_start = today.replace(day=1)
    return {
        "academic_year": year and year.id,
        "available_years": years,
        "classrooms": classrooms,
        "school_timezone": school.timezone,
        "reference_date": today,
        "today_collected": _total_since(valid, school, today),
        "month_collected": _total_since(valid, school, month_start),
        "month_expenses": _total_since(salaries, school, month_start),
        "total_expected": recovery.expected,
        "total_collected": recovery.collected,
        "total_remaining": recovery.remaining,
        "collection_rate": recovery.rate,
        "overdue_amount": recovery.overdue_amount,
        "overdue_students_count": recovery.overdue_students_count,
        "active_payments_count": counts["valid"],
        "cancelled_payments_count": counts["cancelled"],
    }
