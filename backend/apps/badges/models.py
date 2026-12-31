"""Cartes des élèves, et ce qui a été lu pendant un appel."""

import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.core.models import TenantModel


class PupilCard(TenantModel):
    """Carte d'un élève pour une année : une seule en service, les autres sont refusées."""

    student = models.ForeignKey(
        "academics.Student", verbose_name="élève", on_delete=models.CASCADE, related_name="cards"
    )
    academic_year = models.ForeignKey(
        "academics.AcademicYear",
        verbose_name="année scolaire",
        on_delete=models.PROTECT,
        related_name="+",
    )
    # Ce que contient le QR : un tirage impossible à deviner, sans donnée sur l'élève.
    token = models.UUIDField("code du QR", default=uuid.uuid4, unique=True, editable=False)
    replaced_at = models.DateTimeField("remplacée le", null=True, blank=True)
    replaced_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="remplacée par",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
    )
    remark = models.CharField("remarque", max_length=200, blank=True)

    class Meta:
        verbose_name = "carte d'élève"
        verbose_name_plural = "cartes d'élève"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["student", "academic_year"],
                condition=Q(replaced_at__isnull=True),
                name="pupilcard_one_in_service",
            )
        ]

    def __str__(self):
        return f"Carte de {self.student}"

    @property
    def code(self) -> str:
        """En majuscules : le QR est plus petit, donc plus facile à lire."""
        return self.token.hex.upper()


class CardReading(TenantModel):
    """Élève passé à l'appel par sa carte. `read_at` vide : il était là sans sa carte."""

    roll_call = models.ForeignKey(
        "attendance.RollCall",
        verbose_name="appel",
        on_delete=models.CASCADE,
        related_name="readings",
    )
    student = models.ForeignKey(
        "academics.Student",
        verbose_name="élève",
        on_delete=models.CASCADE,
        related_name="card_readings",
    )
    card = models.ForeignKey(
        PupilCard,
        verbose_name="carte",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="readings",
    )
    read_at = models.DateTimeField("scannée le", null=True, blank=True)

    class Meta:
        verbose_name = "carte scannée"
        verbose_name_plural = "cartes scannées"
        ordering = ["roll_call", "read_at"]
        constraints = [
            models.UniqueConstraint(fields=["roll_call", "student"], name="cardreading_unique"),
            models.CheckConstraint(
                condition=Q(card__isnull=True, read_at__isnull=True)
                | Q(card__isnull=False, read_at__isnull=False),
                name="cardreading_card_has_time",
            ),
        ]

    def __str__(self):
        return f"{self.student} – {self.read_at or 'sans carte'}"
