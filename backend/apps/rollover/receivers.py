"""Remplit un poste à pourvoir dès qu'un enseignant y est affecté."""

from django.dispatch import receiver

from apps.academics.signals import teacher_assigned

from .copying import fill_vacancy


@receiver(teacher_assigned, dispatch_uid="rollover.teacher_assigned")
def on_teacher_assigned(sender, classroom, teacher, **kwargs):
    fill_vacancy(classroom, teacher)
