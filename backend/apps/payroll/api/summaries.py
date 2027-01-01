"""Totaux du mois par enseignant."""

from django.db.models import Sum

from apps.finance.models import Payment, SalaryPayment
from apps.payroll.hours import month_hours
from apps.payroll.lessons import Payroll
from apps.payroll.models import HourStatus
from apps.payroll.payslip import amount_for


def summaries(payroll: Payroll, teachers: list) -> list[dict]:
    minutes = {
        (row["teacher"], row["status"]): row["total"]
        for row in month_hours(payroll)
        .filter(teacher__in=teachers)
        .order_by()
        .values("teacher", "status")
        .annotate(total=Sum("minutes"))
    }
    paid = dict(
        SalaryPayment.objects.filter(
            teacher__in=teachers, month=payroll.month, status=Payment.Status.VALID
        ).values_list("teacher", "paid_at")
    )

    def total(teacher, status) -> int:
        return minutes.get((teacher.pk, status), 0)

    return [
        {
            "teacher": teacher.pk,
            "name": str(teacher),
            "hourly_rate": teacher.hourly_rate,
            "pending_minutes": total(teacher, HourStatus.PENDING),
            "validated_minutes": total(teacher, HourStatus.VALIDATED),
            "rejected_minutes": total(teacher, HourStatus.REJECTED),
            "uncounted_minutes": total(teacher, HourStatus.NOT_COUNTED),
            "validated_amount": amount_for(
                total(teacher, HourStatus.VALIDATED), teacher.hourly_rate or 0
            ),
            "paid_at": paid.get(teacher.pk),
        }
        for teacher in teachers
    ]
