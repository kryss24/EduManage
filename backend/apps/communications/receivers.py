"""Abonnements aux évènements métier, reçus une fois la transaction enregistrée.

Le contexte d'école a disparu avec la transaction : chacun pose le sien.
"""

from django.dispatch import receiver

from apps.attendance.signals import roll_call_closed, roll_call_corrected
from apps.core.rls import school_context
from apps.finance.signals import payment_cancelled, payment_recorded
from apps.grades.signals import grades_published

from .attendance_alerts import alert_parents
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


@receiver(roll_call_closed, dispatch_uid="communications.roll_call_closed")
def on_roll_call_closed(sender, roll_call, **kwargs):
    with school_context(roll_call.school_id):
        alert_parents(roll_call)


@receiver(roll_call_corrected, dispatch_uid="communications.roll_call_corrected")
def on_roll_call_corrected(sender, roll_call, students, **kwargs):
    with school_context(roll_call.school_id):
        alert_parents(roll_call, students)
