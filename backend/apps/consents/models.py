"""Accords donnés par les parents : lignes ajoutées, jamais modifiées. C'est la preuve."""

from django.conf import settings
from django.db import models

from apps.core.models import ImmutableMixin, TenantModel, TimeStampedModel


class TermsAcceptance(ImmutableMixin, TimeStampedModel):
    """Une fois par compte, pour toutes ses écoles."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="compte",
        on_delete=models.CASCADE,
        related_name="terms_acceptances",
    )
    version = models.CharField("version acceptée", max_length=20)

    class Meta:
        verbose_name = "conditions acceptées"
        verbose_name_plural = "conditions acceptées"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "version"], name="termsacceptance_user_version_unique"
            )
        ]

    def __str__(self):
        return f"{self.user_id} – version {self.version}"


class PhotoConsent(ImmutableMixin, TenantModel):
    """Réponse d'un parent pour la photo d'un enfant. La plus récente compte."""

    class Choice(models.TextChoices):
        ALLOWED = "ALLOWED", "Acceptée"
        REFUSED = "REFUSED", "Refusée"

    student = models.ForeignKey(
        "academics.Student",
        verbose_name="élève",
        on_delete=models.CASCADE,
        related_name="photo_consents",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="compte du parent",
        on_delete=models.CASCADE,
        related_name="+",
    )
    choice = models.CharField("réponse", max_length=7, choices=Choice.choices)

    class Meta:
        verbose_name = "accord pour la photo"
        verbose_name_plural = "accords pour la photo"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["student", "user", "-created_at"], name="photoconsent_latest_idx")
        ]

    def __str__(self):
        return f"{self.student_id} – {self.choice}"
