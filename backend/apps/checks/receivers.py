"""Revoit les constats dès que la direction corrige, sans attendre le prochain passage."""

from django.dispatch import receiver

from apps.attendance.signals import justification_changed, roll_call_corrected
from apps.checkins.signals import check_in_noted
from apps.core.rls import school_context

from .runner import check_school


@receiver(roll_call_corrected, dispatch_uid="checks.roll_call_corrected")
def on_roll_call_corrected(sender, roll_call, **kwargs):
    with school_context(roll_call.school_id):
        check_school(roll_call.school, [roll_call.date])


@receiver(check_in_noted, dispatch_uid="checks.check_in_noted")
def on_check_in_noted(sender, check_in, **kwargs):
    with school_context(check_in.school_id):
        check_school(check_in.school, [check_in.date])


@receiver(justification_changed, dispatch_uid="checks.justification_changed")
def on_justification_changed(sender, justification, **kwargs):
    with school_context(justification.school_id):
        check_school(justification.school, [justification.start_date])
