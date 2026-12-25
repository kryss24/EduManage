"""Abonnements aux évènements métier, reçus une fois la transaction enregistrée.

Le contexte d'école a disparu avec la transaction : chacun pose le sien.
"""

from django.dispatch import receiver

from apps.core.rls import school_context
from apps.finance.signals import payment_cancelled, payment_recorded
from apps.grades.signals import grades_published

from .notifications import (
    notify_grades_published,
    notify_payment_cancelled,
    notify_payment_recorded,
)


@receiver(grades_published, dispatch_uid="communications.grades_published")
def on_grades_published(sender, classroom_sequence, **kwargs):
    with school_context(classroom_sequence.school_id):
        notify_grades_published(classroom_sequence)


@receiver(payment_recorded, dispatch_uid="communications.payment_recorded")
def on_payment_recorded(sender, payment, **kwargs):
    with school_context(payment.school_id):
        notify_payment_recorded(payment)


@receiver(payment_cancelled, dispatch_uid="communications.payment_cancelled")
def on_payment_cancelled(sender, payment, **kwargs):
    with school_context(payment.school_id):
        notify_payment_cancelled(payment)
