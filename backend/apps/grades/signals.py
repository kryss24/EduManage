"""Signaux du circuit des notes, émis une fois la transaction enregistrée.

Argument : `classroom_sequence`. Aucun abonné pour l'instant ; l'espace parent
(B5c) s'abonnera à `grades_published`.
"""

from django.dispatch import Signal

grades_submitted = Signal()
grades_published = Signal()
