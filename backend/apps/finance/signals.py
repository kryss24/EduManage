"""Signal des encaissements, émis une fois la transaction enregistrée.

Argument : `payment`. Abonné : `apps.communications` (notification au parent).
"""

from django.dispatch import Signal

payment_recorded = Signal()
