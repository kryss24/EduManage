"""Téléphones qui reçoivent les alertes, et alertes en attente d'envoi."""

from django.conf import settings
from django.db import models

from apps.core.models import TenantModel, TimeStampedModel


class PushDevice(TimeStampedModel):
    """Navigateur d'un parent, pour toutes ses écoles.

    L'adresse est donnée par le service du navigateur (Google, Apple, Mozilla,
    Microsoft). Qui la connaît peut écrire à ce téléphone : elle ne sort jamais.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="compte",
        on_delete=models.CASCADE,
        related_name="push_devices",
    )
    endpoint = models.CharField("adresse d'envoi", max_length=1000)
    fingerprint = models.CharField("empreinte SHA-256 de l'adresse", max_length=64, unique=True)
    p256dh = models.CharField("clé publique du navigateur", max_length=100)
    auth = models.CharField("secret du navigateur", max_length=40)
    name = models.CharField("appareil", max_length=50)
    discreet = models.BooleanField("sans prénom sur l'écran verrouillé", default=False)

    class Meta:
        verbose_name = "téléphone alerté"
        verbose_name_plural = "téléphones alertés"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.name} – {self.user_id}"


class PushDelivery(TenantModel):
    """Une alerte à envoyer à un téléphone. Supprimée dès qu'elle est partie."""

    device = models.ForeignKey(
        PushDevice, verbose_name="téléphone", on_delete=models.CASCADE, related_name="deliveries"
    )
    notification = models.ForeignKey(
        "communications.Notification",
        verbose_name="notification",
        on_delete=models.CASCADE,
        related_name="deliveries",
    )
    text = models.CharField("texte", max_length=300)
    due_at = models.DateTimeField("à envoyer à partir de")
    attempts = models.PositiveSmallIntegerField("essais", default=0)

    class Meta:
        verbose_name = "alerte à envoyer"
        verbose_name_plural = "alertes à envoyer"
        ordering = ["due_at"]
        indexes = [models.Index(fields=["due_at"], name="pushdelivery_due_idx")]

    def __str__(self):
        return f"{self.device_id} – {self.due_at}"
