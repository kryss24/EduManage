"""Réglages de l'appel des élèves et du pointage des enseignants."""

from datetime import time

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q


class RollCallMode(models.TextChoices):
    HALF_DAY = "HALF_DAY", "Matin et après-midi"
    LESSON = "LESSON", "À chaque cours"


class PresenceSettings(models.Model):
    """Partie de `SchoolSettings`, dans la même table."""

    roll_call_mode = models.CharField(
        "quand faire l'appel",
        max_length=8,
        choices=RollCallMode.choices,
        default=RollCallMode.HALF_DAY,
        db_default="HALF_DAY",
    )
    afternoon_starts_at = models.TimeField(
        "début de l'après-midi", default=time(12), db_default=time(12)
    )
    late_after_minutes = models.PositiveSmallIntegerField(
        "en retard à partir de (minutes)",
        default=10,
        db_default=10,
        validators=[MinValueValidator(1), MaxValueValidator(60)],
    )

    check_in_enabled = models.BooleanField("pointage actif", default=False, db_default=False)
    # Posé par le serveur : avant ce jour, aucune arrivée n'est attendue.
    check_in_since = models.DateField("pointage depuis le", null=True, blank=True)
    check_in_mode = models.CharField(
        "quand pointer",
        max_length=8,
        choices=RollCallMode.choices,
        default=RollCallMode.HALF_DAY,
        db_default="HALF_DAY",
    )
    check_in_opens_before = models.PositiveSmallIntegerField(
        "pointage possible avant le début (minutes)",
        default=10,
        db_default=10,
        validators=[MaxValueValidator(60)],
    )
    check_in_late_after = models.PositiveSmallIntegerField(
        "enseignant en retard à partir de (minutes)",
        default=15,
        db_default=15,
        validators=[MinValueValidator(1), MaxValueValidator(60)],
    )

    class Meta:
        abstract = True


PRESENCE_CONSTRAINTS = [
    models.CheckConstraint(
        condition=Q(late_after_minutes__gte=1, late_after_minutes__lte=60),
        name="settings_late_minutes_range",
    ),
    models.CheckConstraint(
        condition=Q(
            check_in_opens_before__lte=60, check_in_late_after__gte=1, check_in_late_after__lte=60
        ),
        name="settings_check_in_range",
    ),
]
