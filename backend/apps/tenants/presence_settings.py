"""Réglages de l'appel, du pointage, des alertes, des contrôles et des heures payées."""

from datetime import time

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q


class RollCallMode(models.TextChoices):
    HALF_DAY = "HALF_DAY", "Matin et après-midi"
    LESSON = "LESSON", "À chaque cours"


def _switch(label: str) -> models.BooleanField:
    return models.BooleanField(label, default=True, db_default=True)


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

    absence_alerts = _switch("prévenir les parents des absences et des retards")
    check_missing_check_in = _switch("signaler un cours sans pointage")
    check_missing_roll_call = _switch("signaler un appel non fait")
    check_wrong_room = _switch("signaler une autre salle scannée")
    check_left_during_day = _switch("signaler un élève présent puis absent")
    check_phone_clock = _switch("signaler une heure de téléphone douteuse")
    check_repeated_absences = _switch("signaler les absences répétées")
    repeated_absence_hours = models.PositiveSmallIntegerField(
        "absences répétées à partir de (heures non justifiées)",
        default=10,
        db_default=10,
        validators=[MinValueValidator(1), MaxValueValidator(200)],
    )

    uncounted_after_minutes = models.PositiveSmallIntegerField(
        "cours non compté si l'enseignant arrive après (minutes)",
        default=60,
        db_default=60,
        validators=[MinValueValidator(1), MaxValueValidator(240)],
    )
    suggest_deductions = models.BooleanField(
        "proposer une retenue pour les cours non faits", default=False, db_default=False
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
    models.CheckConstraint(
        condition=Q(repeated_absence_hours__gte=1, repeated_absence_hours__lte=200),
        name="settings_repeated_absence_range",
    ),
    models.CheckConstraint(
        condition=Q(uncounted_after_minutes__gte=1, uncounted_after_minutes__lte=240),
        name="settings_uncounted_after_range",
    ),
]
