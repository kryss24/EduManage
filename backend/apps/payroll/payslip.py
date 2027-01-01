"""Ce qu'un enseignant doit toucher pour un mois, ligne par ligne, et ce que le paiement fige."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from itertools import groupby

from apps.academics.models import Teacher
from apps.attendance.summary import hours_label
from apps.core.exceptions import BusinessError
from apps.finance.models import Payment, SalaryPayment
from apps.finance.months import month_label

from .lessons import Payroll
from .models import (
    Deduction,
    HourCorrection,
    HourStatus,
    LineKind,
    SalaryLine,
    TeachingHour,
)

Kind = LineKind


def amount_for(minutes: int, rate: int) -> int:
    """Au franc le plus proche ; une moitié compte pour un franc."""
    amount = (abs(minutes) * rate + 30) // 60
    return amount if minutes >= 0 else -amount


@dataclass
class Payslip:
    teacher: Teacher
    month: date
    is_hourly: bool
    lines: list[SalaryLine] = field(default_factory=list)
    pending: list[TeachingHour] = field(default_factory=list)
    settled: dict = field(default_factory=dict)  # modèle → identifiants réglés par le versement

    @property
    def total(self) -> int | None:
        """Sans détail : le salaire mensuel, s'il est connu."""
        if self.is_hourly or self.lines:
            return sum(line.amount for line in self.lines)
        return self.teacher.monthly_salary

    @property
    def pending_minutes(self) -> int:
        return sum(hour.minutes for hour in self.pending)

    def add(self, kind: str, label: str, amount: int, minutes=None, rate=None) -> None:
        line = SalaryLine(kind=kind, label=label, amount=amount, minutes=minutes, rate=rate)
        self.lines.append(line)


def _hours_line(slip: Payslip, kind: str, label: str, hours: list[TeachingHour]) -> None:
    minutes = sum(h.minutes for h in hours if h.status == HourStatus.VALIDATED)
    if minutes:
        rate = slip.teacher.hourly_rate or 0
        slip.add(kind, label, amount_for(minutes, rate), minutes, rate)


def _paid_months(teacher: Teacher) -> set[date]:
    paid = SalaryPayment.objects.filter(teacher=teacher, status=Payment.Status.VALID)
    return set(paid.values_list("month", flat=True))


def _unpaid_hours(slip: Payslip, payroll: Payroll) -> dict[date, list[TeachingHour]]:
    """Heures du mois, et celles données après le versement d'un mois précédent."""
    paid = _paid_months(slip.teacher)
    rows = TeachingHour.objects.filter(
        teacher=slip.teacher, salary__isnull=True, date__lte=payroll.last_day
    ).order_by("date", "start_time")
    months = groupby(rows, key=lambda hour: hour.date.replace(day=1))
    return {month: list(hours) for month, hours in months if month == slip.month or month in paid}


def _add_corrections(slip: Payslip) -> None:
    rows = HourCorrection.objects.filter(
        hour__teacher=slip.teacher, salary__isnull=True, hour__salary__isnull=False
    ).select_related("hour")
    slip.settled[HourCorrection] = [row.pk for row in rows]

    def group(row):
        return row.hour.date.replace(day=1), row.minutes < 0, row.rate

    for (month, too_many, rate), items in groupby(sorted(rows, key=group), key=group):
        minutes = sum(row.minutes for row in items)
        sense = "en trop" if too_many else "oubliées"
        label = f"Correction de {month_label(month)} : {hours_label(abs(minutes))} {sense}"
        slip.add(Kind.CORRECTION, label, amount_for(minutes, rate), minutes, rate)


def _hourly(slip: Payslip, payroll: Payroll) -> None:
    by_month = _unpaid_hours(slip, payroll)
    _hours_line(slip, Kind.HOURS, "Heures validées", by_month.get(slip.month, []))
    for month, hours in by_month.items():
        if month != slip.month:
            label = f"Heures de {month_label(month)}, après le versement"
            _hours_line(slip, Kind.LATE_HOURS, label, hours)
    every = [hour for hours in by_month.values() for hour in hours]
    slip.pending = [hour for hour in every if hour.status == HourStatus.PENDING]
    slip.settled[TeachingHour] = [hour.pk for hour in every]
    _add_corrections(slip)


def _fixed(slip: Payslip, payroll: Payroll) -> None:
    decision = Deduction.objects.filter(
        teacher=slip.teacher, month=slip.month, salary__isnull=True
    ).first()
    if decision is None:
        return
    slip.settled[Deduction] = [decision.pk]
    if payroll.is_active and decision.amount and slip.teacher.monthly_salary:
        slip.add(Kind.SALARY, "Salaire mensuel", slip.teacher.monthly_salary)
        slip.add(Kind.DEDUCTION, f"Retenue : {decision.reason}", -decision.amount)


def payslip(payroll: Payroll, teacher: Teacher) -> Payslip:
    """À lire après `hours.record_month`, qui relève les derniers cours."""
    slip = Payslip(teacher, payroll.month, payroll.pays_hours_of(teacher))
    (_hourly if slip.is_hourly else _fixed)(slip, payroll)
    return slip


def _refuse(message: str, code: str):
    raise BusinessError(message, code=code)


def agreed_amount(slip: Payslip, wanted: int | None) -> int | None:
    """Montant à verser d'après le détail ; sans détail, le montant demandé.

    Le montant d'un vacataire ne se choisit pas ; celui d'un permanent peut être ajusté.
    """
    if slip.pending:
        _refuse(
            f"{hours_label(slip.pending_minutes)} attendent encore la validation de la direction.",
            "hours_pending",
        )
    if not slip.is_hourly and not slip.lines:
        return wanted
    total = slip.total
    if slip.is_hourly and wanted is not None and wanted != total:
        _refuse("Les heures ont changé : vérifiez le nouveau montant.", "amount_changed")
    if not slip.is_hourly and wanted is not None and wanted != total:
        slip.add(Kind.ADJUSTMENT, "Ajustement", wanted - total)
        total = wanted
    if total <= 0:
        _refuse("Il n'y a rien à payer pour ce mois.", "nothing_to_pay")
    return total


def settle(slip: Payslip, payment: SalaryPayment) -> None:
    """Garde le détail et fige ce qu'il règle."""
    for position, line in enumerate(slip.lines, start=1):
        line.school, line.payment, line.position = payment.school, payment, position
    SalaryLine.objects.bulk_create(slip.lines)
    for model, ids in slip.settled.items():
        model.objects.filter(pk__in=ids).update(salary=payment)


def release(payment: SalaryPayment) -> None:
    """Un versement annulé rend ses heures : elles se décident et se paient de nouveau."""
    corrections = HourCorrection.objects.filter(hour__salary=payment)
    later = corrections.filter(salary__isnull=False).exclude(salary=payment).first()
    if later:
        _refuse(
            f"Annulez d'abord le salaire de {month_label(later.salary.month)}, "
            "qui corrige ce mois.",
            "salary_corrected_later",
        )
    corrections.delete()
    for model in (TeachingHour, HourCorrection, Deduction):
        model.objects.filter(salary=payment).update(salary=None)
