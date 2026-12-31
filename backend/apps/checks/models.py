"""Constats des contrôles automatiques, à traiter par la direction."""

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.core.models import TenantModel


class FindingKind(models.TextChoices):
    MISSING_CHECK_IN = "MISSING_CHECK_IN", "Cours sans pointage"
    MISSING_ROLL_CALL = "MISSING_ROLL_CALL", "Appel non fait"
    WRONG_ROOM = "WRONG_ROOM", "Autre salle scannée"
    LEFT_DURING_DAY = "LEFT_DURING_DAY", "Élève présent puis absent"
    PHONE_CLOCK = "PHONE_CLOCK", "Heure du téléphone à vérifier"
    REPEATED_ABSENCES = "REPEATED_ABSENCES", "Absences répétées"


class Finding(TenantModel):
    """Une situation à vérifier. `key` la reconnaît : elle n'est signalée qu'une fois.

    Fermée sans `closed_by` : la situation s'est réglée d'elle-même.
    """

    kind = models.CharField("contrôle", max_length=17, choices=FindingKind.choices)
    key = models.CharField("repère", max_length=120)
    label = models.CharField("constat", max_length=100)
    day = models.DateField("jour")
    time = models.TimeField("heure", null=True, blank=True)
    student = models.ForeignKey(
        "academics.Student",
        verbose_name="élève",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="+",
    )
    teacher = models.ForeignKey(
        "academics.Teacher",
        verbose_name="enseignant",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="+",
    )
    classroom = models.ForeignKey(
        "academics.Classroom",
        verbose_name="classe",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="+",
    )
    roll_call = models.ForeignKey(
        "attendance.RollCall",
        verbose_name="appel",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="+",
    )
    check_in = models.ForeignKey(
        "checkins.CheckIn",
        verbose_name="arrivée",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="+",
    )
    comment = models.CharField("commentaire", max_length=300, blank=True)
    closed_at = models.DateTimeField("traité le", null=True, blank=True)
    closed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="traité par",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
    )

    class Meta:
        verbose_name = "constat"
        verbose_name_plural = "constats"
        ordering = ["-day", "-time", "pk"]
        constraints = [
            models.UniqueConstraint(fields=["school", "key"], name="finding_key_unique"),
            models.CheckConstraint(
                condition=Q(closed_at__isnull=False) | Q(closed_by__isnull=True, comment=""),
                name="finding_open_untouched",
            ),
        ]
        indexes = [models.Index(fields=["school", "closed_at", "-day"], name="finding_list_idx")]

    def __str__(self):
        return f"{self.label} – {self.day}"
