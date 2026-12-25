"""Recouvrement par classe, impayés et solde d'une période."""

from __future__ import annotations

import datetime
from collections import defaultdict
from collections.abc import Iterator
from dataclasses import dataclass

from django.db.models import Count, Sum
from django.db.models.functions import TruncMonth

from apps.academics.api.services.context import school_midnight, school_today, school_zone
from apps.academics.models import AcademicYear, StudentGuardian
from apps.finance.dues import OVERDUE
from apps.finance.models import FeeConfig, FeeInstallment, Payment, SalaryPayment
from apps.finance.months import add_months, format_month
from apps.finance.recovery import compute_recovery
from apps.tenants.models import School

from .payment_queries import Account, school_years, select_year, student_accounts, year_classrooms
from .salary_queries import monthly_payroll


def recovery_report(school: School, year_id=None) -> dict:
    """Mêmes chiffres que la synthèse des paiements, classe par classe."""
    years = school_years(school)
    year = select_year(years, year_id)
    accounts = student_accounts(school, year)
    by_classroom = defaultdict(list)
    for account in accounts:
        by_classroom[account.classroom.id].append(account)
    configured = set(
        FeeConfig.objects.filter(academic_year=year).values_list("classroom_id", flat=True)
    )
    return {
        "academic_year": year and year.id,
        "academic_year_label": year and year.label,
        "available_years": years,
        "reference_date": school_today(school),
        "total": compute_recovery(accounts),
        "classrooms": [
            {
                "classroom": classroom,
                "configured": classroom.id in configured,
                "recovery": compute_recovery(by_classroom[classroom.id]),
            }
            for classroom in year_classrooms(year)
        ],
    }


@dataclass
class UnpaidRow:
    """Élève actif qui doit encore de l'argent."""

    account: Account
    oldest_due_date: datetime.date
    days_overdue: int
    guardian_phone: str | None = None


def _unpaid_row(account: Account, today: datetime.date, filters: dict) -> UnpaidRow | None:
    if not account.student.is_active or account.total_remaining <= 0:
        return None
    min_days = filters["min_days_overdue"]
    label = filters["installment_label"]
    late_only = filters["overdue_only"] or min_days > 0
    due = [item for item in account.installments if item["remaining_amount"] > 0]
    # Les critères portent sur une même tranche : celle qui est demandée, en retard.
    matching = [
        item
        for item in due
        if (not label or item["label"] == label)
        and (not late_only or item["status"] == OVERDUE)
        and (not min_days or (today - item["due_date"]).days >= min_days)
    ]
    if not matching:
        return None
    late = [item["due_date"] for item in account.overdue_installments]
    return UnpaidRow(
        account=account,
        oldest_due_date=min(item["due_date"] for item in due),
        days_overdue=(today - min(late)).days if late else 0,
    )


def unpaid_rows(school: School, year: AcademicYear | None, filters: dict) -> list[UnpaidRow]:
    """Élèves en dette, par ordre alphabétique."""
    accounts = student_accounts(
        school, year, classroom_id=filters.get("classroom"), search=filters["search"]
    )
    today = school_today(school)
    rows = (_unpaid_row(account, today, filters) for account in accounts)
    return [row for row in rows if row is not None]


def attach_phones(rows: list[UnpaidRow]) -> list[UnpaidRow]:
    """Téléphone du premier tuteur enregistré, en une requête."""
    links = StudentGuardian.objects.filter(student__in=[row.account.student.id for row in rows])
    phones = dict(links.order_by("-created_at", "-id").values_list("student_id", "guardian__phone"))
    for row in rows:
        row.guardian_phone = phones.get(row.account.student.id)
    return rows


def iter_unpaid(school: School, year: AcademicYear | None, filters: dict) -> Iterator[UnpaidRow]:
    """Impayés classe par classe : une seule classe est en mémoire à la fois."""
    for classroom in year_classrooms(year):
        if filters.get("classroom") in (None, classroom.id):
            rows = unpaid_rows(school, year, {**filters, "classroom": classroom.id})
            yield from attach_phones(rows)


def installment_labels(year: AcademicYear | None) -> list[str]:
    items = FeeInstallment.objects.filter(fee_config__academic_year=year)
    return list(dict.fromkeys(items.order_by("order", "label").values_list("label", flat=True)))


def _by_month(queryset, school: School) -> dict:
    """Total et nombre de paiements par mois civil, à l'heure de l'école."""
    rows = (
        queryset.order_by()
        .annotate(paid_month=TruncMonth("paid_at", tzinfo=school_zone(school)))
        .values_list("paid_month")
        .annotate(Sum("amount"), Count("id"))
    )
    return {format_month(month): (total, count) for month, total, count in rows}


def balance_report(school: School, date_from: datetime.date, date_to: datetime.date) -> dict:
    """Argent entré et sorti pendant la période, bornes comprises."""
    period = {
        "status": Payment.Status.VALID,
        "paid_at__gte": school_midnight(school, date_from),
        "paid_at__lt": school_midnight(school, date_to + datetime.timedelta(days=1)),
    }
    income = _by_month(Payment.objects.for_school(school).filter(**period), school)
    salaries = _by_month(SalaryPayment.objects.for_school(school).filter(**period), school)
    months = []
    month = date_from.replace(day=1)
    while month <= date_to:
        name = format_month(month)
        collected, paid = income.get(name, (0, 0))[0], salaries.get(name, (0, 0))[0]
        months.append(
            {"month": name, "collected": collected, "salaries": paid, "balance": collected - paid}
        )
        month = add_months(month, 1)
    collected = sum(total for total, _ in income.values())
    paid = sum(total for total, _ in salaries.values())
    return {
        "date_from": date_from,
        "date_to": date_to,
        "monthly_payroll": monthly_payroll(school),
        "total_collected": collected,
        "total_salaries": paid,
        "balance": collected - paid,
        "payments_count": sum(count for _, count in income.values()),
        "salaries_count": sum(count for _, count in salaries.values()),
        "months": months,
    }
