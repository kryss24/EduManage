"""Salaires de démonstration : deux mois, un oubli et une erreur annulée."""

import datetime

from django.utils import timezone

from apps.academics.models import Teacher
from apps.accounts.models import User
from apps.finance.api.salary_services import create_salary
from apps.finance.models import Payment, SalaryPayment

from .context import DemoContext

_JANUARY, _FEBRUARY = datetime.date(2026, 1, 1), datetime.date(2026, 2, 1)


def seed_salaries(ctx: DemoContext):
    if SalaryPayment.objects.for_school(ctx.school).exists():
        return
    cashier = User.objects.get(email=f"caisse@{ctx.config['domain']}")
    director = User.objects.get(email=f"admin@{ctx.config['domain']}")
    teachers = list(Teacher.objects.for_school(ctx.school).order_by("email"))

    def pay(teacher, month, minute, **fields):
        moment = datetime.datetime.combine(
            month.replace(day=27), datetime.time(9, minute), tzinfo=datetime.UTC
        )
        create_salary(
            school=ctx.school,
            teacher=teacher,
            month=month,
            paid_at=moment,
            paid_by=cashier,
            **{"amount": teacher.monthly_salary, "payment_method": "BANK_TRANSFER", **fields},
        )
        ctx.summary["salary_payments"] += 1

    for minute, teacher in enumerate(teachers):
        pay(teacher, _JANUARY, minute)
    pay(
        teachers[0],
        _FEBRUARY,
        0,
        amount=15_000,
        payment_method="CASH",
        status=Payment.Status.CANCELLED,
        cancelled_at=timezone.now(),
        cancelled_by=director,
        cancel_reason="Montant mal saisi",
    )
    # Le dernier enseignant attend encore son salaire de février.
    for minute, teacher in enumerate(teachers[:-1], start=1):
        pay(teacher, _FEBRUARY, minute)
