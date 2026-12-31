"""Signaux des présences, émis une fois la transaction enregistrée.

Abonnés : `apps.communications` (alertes aux parents) et `apps.checks` (contrôles).
"""

from django.dispatch import Signal

roll_call_closed = Signal()  # roll_call
roll_call_corrected = Signal()  # roll_call, students (identifiants)
justification_changed = Signal()  # justification
