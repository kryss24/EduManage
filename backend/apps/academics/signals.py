"""Événements de la structure de l'école."""

from django.dispatch import Signal

# Arguments : `classroom`, `teacher`. Émis dans la transaction de l'affectation.
teacher_assigned = Signal()
