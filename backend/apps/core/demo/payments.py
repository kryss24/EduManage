"""Paiements de démonstration : soldés, partiels, en retard et un annulé."""

import datetime

from django.utils import timezone

from apps.academics.models import Enrollment
from apps.accounts.models import User
from apps.finance.api.payment_services import create_payment
from apps.finance.models import Payment

from .context import DemoContext

# Par rang de l'élève dans la classe : (ordre de la tranche, montant, jour, mode).
# Les élèves suivants n'ont rien payé.
_PLANS = [
    [
        (1, 50_000, datetime.date(2025, 9, 10), "CASH"),
        (2, 60_000, datetime.date(2025, 11, 12), "MOBILE_MONEY"),
        (3, 40_000, datetime.date(2026, 2, 10), "CASH"),
    ],
    [
        (1, 50_000, datetime.date(2025, 9, 14), "MOBILE_MONEY"),
        (2, 25_000, datetime.date(2025, 11, 20), "CASH"),
    ],
    [(1, 50_000, datetime.date(2025, 9, 15), "BANK_TRANSFER")],
    [(1, 20_000, datetime.date(2025, 9, 22), "CASH")],
]
_CANCELLED_RANK = 2  # paiement saisi deux fois, dans la première classe


def _planned(classrooms):
    for number, classroom in enumerate(classrooms):
        installments = {item.order: item for item in classroom.fee_config.installments.all()}
        enrollments = Enrollment.objects.filter(classroom=classroom).select_related("student")
        students = [e.student for e in enrollments.order_by("student__matricule")]
        for rank, (student, plan) in enumerate(zip(students, _PLANS, strict=False)):
            for order, amount, day, method in plan:
                yield day, student, installments[order], amount, method, False
            if number == 0 and rank == _CANCELLED_RANK:
                day = datetime.date(2025, 11, 14)
                yield day, student, installments[2], 60_000, "CASH", True


def seed_payments(ctx: DemoContext, classrooms):
    if Payment.objects.for_school(ctx.school).exists():
        return  # déjà en place, et un paiement ne se remplace pas
    cashier = User.objects.get(email=f"caisse@{ctx.config['domain']}")
    director = User.objects.get(email=f"admin@{ctx.config['domain']}")
    # Par date, pour que les numéros de reçu se suivent dans l'ordre.
    planned = sorted(_planned(classrooms), key=lambda row: (row[0], row[1].matricule))
    for minute, (day, student, installment, amount, method, cancelled) in enumerate(planned):
        moment = datetime.datetime.combine(day, datetime.time(9), tzinfo=datetime.UTC)
        payment = create_payment(
            paid_at=moment + datetime.timedelta(minutes=minute),
            school=ctx.school,
            student=student,
            installment=installment,
            amount=amount,
            payment_method=method,
            cashier=cashier,
        )
        if cancelled:
            payment.status = Payment.Status.CANCELLED
            payment.cancelled_at = timezone.now()
            payment.cancelled_by = director
            payment.cancel_reason = "Paiement saisi par erreur"
            payment.save()
        ctx.summary["payments"] += 1
