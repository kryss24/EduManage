"""Signaux du circuit des notes, émis une fois la transaction enregistrée.

Argument : `classroom_sequence`. `apps.communications` est abonnée à
`grades_published` (notification aux parents) ; rien n'écoute `grades_submitted`.
"""

from django.dispatch import Signal

grades_submitted = Signal()
grades_published = Signal()
