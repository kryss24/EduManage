"""Exports de bulletins : file d'attente et archives, dans PostgreSQL."""

from django.conf import settings
from django.db import models
from django.db.models import F, Q

from apps.core.models import TenantModel


class ExportStatus(models.TextChoices):
    PENDING = "PENDING", "En attente"
    RUNNING = "RUNNING", "En cours"
    COMPLETED = "COMPLETED", "Terminé"
    FAILED = "FAILED", "Échec"


ACTIVE_STATUSES = [ExportStatus.PENDING, ExportStatus.RUNNING]


class ExportJob(TenantModel):
    """Archive des bulletins d'une classe, supprimée après 24 heures.

    Donnée technique : elle ne bloque la suppression d'aucun autre objet.
    `archive` pèse plusieurs Mo : à exclure des lectures (`defer`).
    """

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="auteur",
        on_delete=models.CASCADE,
        related_name="export_jobs",
    )
    classroom = models.ForeignKey(
        "academics.Classroom", verbose_name="classe", on_delete=models.CASCADE, related_name="+"
    )
    sequence = models.ForeignKey(
        "academics.Sequence", verbose_name="séquence", on_delete=models.CASCADE, related_name="+"
    )
    status = models.CharField(
        "état", max_length=10, choices=ExportStatus.choices, default=ExportStatus.PENDING
    )
    attempts = models.PositiveSmallIntegerField("essais", default=0)
    heartbeat_at = models.DateTimeField("dernier signe du traitement", null=True, blank=True)
    total_students = models.PositiveSmallIntegerField("bulletins à créer")
    processed_students = models.PositiveSmallIntegerField("bulletins créés", default=0)
    archive = models.BinaryField("archive", null=True, blank=True)
    expires_at = models.DateTimeField("expire le")

    class Meta:
        verbose_name = "export de bulletins"
        verbose_name_plural = "exports de bulletins"
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["created_by", "classroom", "sequence"],
                condition=Q(status__in=["PENDING", "RUNNING"]),
                name="exportjob_one_active",
            ),
            models.CheckConstraint(
                condition=Q(processed_students__lte=F("total_students")),
                name="exportjob_progress_range",
            ),
            models.CheckConstraint(
                condition=Q(status="COMPLETED", archive__isnull=False)
                | (~Q(status="COMPLETED") & Q(archive__isnull=True)),
                name="exportjob_archive_when_completed",
            ),
        ]
        indexes = [
            models.Index(
                fields=["created_at"],
                condition=Q(status__in=["PENDING", "RUNNING"]),
                name="exportjob_queue_idx",
            ),
            models.Index(fields=["expires_at"], name="exportjob_expires_idx"),
        ]

    def __str__(self):
        return f"{self.classroom} – {self.sequence} – {self.get_status_display()}"
