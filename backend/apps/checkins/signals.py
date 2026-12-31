"""Signal du pointage, émis une fois la transaction enregistrée. Abonné : `apps.checks`."""

from django.dispatch import Signal

check_in_noted = Signal()  # check_in : arrivée notée ou corrigée par la direction
