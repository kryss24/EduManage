"""Salaires versés et situation du mois, enseignant par enseignant."""

from __future__ import annotations

import datetime

from django.db.models import Count, Exists, OuterRef, Prefetch, Q, Sum

from apps.academics.models import Teacher
from apps.finance.models import Payment, SalaryPayment
from apps.tenants.models import School

PAID, UNPAID = "PAID", "UNPAID"


def salary_payments(school: School):
    return SalaryPayment.objects.for_school(school).select_related(
        "teacher", "paid_by", "cancelled_by"
    )


def monthly_payroll(school: School) -> int:
    """Somme des salaires mensuels des enseignants actifs."""
    active = Teacher.objects.for_school(school).filter(is_active=True)
    return active.aggregate(total=Sum("monthly_salary"))["total"] or 0


def teachers_for_month(school: School, month: datetime.date):
    """Enseignants actifs, et ceux partis depuis mais payés ce mois-là."""
    paid = SalaryPayment.objects.filter(month=month, status=Payment.Status.VALID)
    return (
        Teacher.objects.for_school(school)
        .annotate(is_paid=Exists(paid.filter(teacher=OuterRef("pk"))))
        .filter(Q(is_active=True) | Q(is_paid=True))
        .prefetch_related(
            Prefetch(
                "salary_payments", queryset=paid.select_related("paid_by"), to_attr="month_payments"
            )
        )
        .order_by("last_name", "first_name", "id")
    )


def month_totals(school: School, month: datetime.date) -> dict:
    """Totaux de toute l'école, quels que soient les filtres de la liste."""
    counts = teachers_for_month(school, month).aggregate(
        paid=Count("id", filter=Q(is_paid=True)), unpaid=Count("id", filter=Q(is_paid=False))
    )
    valid = SalaryPayment.objects.for_school(school).filter(
        month=month, status=Payment.Status.VALID
    )
    return {
        "total_monthly_payroll": monthly_payroll(school),
        "paid_count": counts["paid"],
        "unpaid_count": counts["unpaid"],
        "paid_total_for_month": valid.aggregate(total=Sum("amount"))["total"] or 0,
    }


def filter_teachers(teachers, status: str | None, search: str):
    if status:
        teachers = teachers.filter(is_paid=status == PAID)
    for term in search.split():
        teachers = teachers.filter(
            Q(last_name__icontains=term) | Q(first_name__icontains=term) | Q(email__icontains=term)
        )
    return teachers
