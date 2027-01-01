"""Reçu de salaire : lu en base, puis confié à `apps.reports.pdf`."""

from __future__ import annotations

from django.utils import timezone

from apps.academics.api.services.context import school_zone
from apps.attendance.summary import hours_label
from apps.core.files import safe_name
from apps.finance.api.payment_serializers import full_name
from apps.finance.models import SalaryPayment
from apps.finance.money import amount_in_words, format_amount
from apps.finance.months import month_label

from .documents import get_letterhead
from .pdf.salary_receipt import SalaryReceiptData, render_salary_receipt


def salary_receipt_filename(payment: SalaryPayment) -> str:
    return f"recu-{safe_name(payment.reference)}.pdf"


def _detail(line) -> tuple[str, str]:
    label = line.label
    if line.rate and line.minutes > 0:
        label = f"{label} : {hours_label(line.minutes)} à {format_amount(line.rate)} l'heure"
    sign = "- " if line.amount < 0 else ""
    return label, sign + format_amount(abs(line.amount))


def salary_receipt_pdf(payment: SalaryPayment) -> bytes:
    """La note, interne, n'y figure pas."""
    paid_at = timezone.localtime(payment.paid_at, school_zone(payment.school))
    data = SalaryReceiptData(
        reference=payment.reference,
        month=month_label(payment.month),
        teacher_name=full_name(payment.teacher),
        amount=format_amount(payment.amount),
        amount_in_words=amount_in_words(payment.amount),
        method=payment.get_payment_method_display(),
        paid_on=paid_at.strftime("%d/%m/%Y"),
        paid_by=full_name(payment.paid_by),
        detail=tuple(_detail(line) for line in payment.lines.all()),
    )
    return render_salary_receipt(data, get_letterhead(payment.school))
