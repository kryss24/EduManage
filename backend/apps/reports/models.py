"""Exports de bulletins et modèles de documents importés par les écoles."""

from django.conf import settings
from django.db import models
from django.db.models import F, Q

from apps.core.models import ImmutableMixin, TenantModel

# Un fond A4 à 200 points par pouce tient largement dans cette taille.
MAX_BACKGROUND_BYTES = 1024 * 1024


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


class DocumentTemplate(TenantModel):
    """Document d'une école, vierge ou déjà rempli, avec l'emplacement de chaque information.

    `zones` est le brouillon ; « Utiliser ce modèle » en fait une `TemplateVersion`.
    Les zones sont décrites dans `apps.reports.zones`.
    """

    class Kind(models.TextChoices):
        REPORT_CARD = "report_card", "Bulletin"
        STUDENT_CARD = "student_card", "Carte d'élève"
        HONOR_ROLL = "honor_roll", "Tableau d'honneur"

    kind = models.CharField("document", max_length=12, choices=Kind.choices)
    name = models.CharField("nom", max_length=60)
    width = models.FloatField("largeur en mm")
    height = models.FloatField("hauteur en mm")
    zones = models.JSONField("zones du brouillon", default=list, blank=True)
    is_used = models.BooleanField("utilisé", default=False)
    # Supprimé par l'école, mais encore nécessaire à des bulletins publiés.
    archived_at = models.DateTimeField("supprimé le", null=True, blank=True)

    class Meta:
        verbose_name = "modèle de document"
        verbose_name_plural = "modèles de documents"
        ordering = ["-is_used", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "kind"],
                condition=Q(is_used=True),
                name="documenttemplate_one_used",
            ),
            models.CheckConstraint(
                condition=Q(is_used=False) | Q(archived_at__isnull=True),
                name="documenttemplate_used_not_archived",
            ),
        ]

    def __str__(self):
        return self.name


class TemplatePage(ImmutableMixin, TenantModel):
    """Fond d'une face, redessiné à l'import : jamais le fichier reçu."""

    class Side(models.TextChoices):
        FRONT = "front", "Recto"
        BACK = "back", "Verso"

    template = models.ForeignKey(
        DocumentTemplate, verbose_name="modèle", on_delete=models.CASCADE, related_name="pages"
    )
    side = models.CharField("face", max_length=5, choices=Side.choices)
    data = models.BinaryField("image")
    byte_size = models.PositiveIntegerField("taille en octets")
    sha256 = models.CharField("empreinte SHA-256", max_length=64)

    class Meta:
        verbose_name = "fond d'un modèle"
        verbose_name_plural = "fonds des modèles"
        ordering = ["-side"]  # recto, puis verso
        constraints = [
            models.UniqueConstraint(fields=["template", "side"], name="templatepage_side_unique"),
            models.CheckConstraint(
                condition=Q(byte_size__gte=1, byte_size__lte=MAX_BACKGROUND_BYTES),
                name="templatepage_byte_size_range",
            ),
        ]

    def __str__(self):
        return f"{self.template} – {self.get_side_display()}"


class TemplateVersion(ImmutableMixin, TenantModel):
    """Zones telles que l'école les a mises en service : un bulletin publié garde la sienne."""

    template = models.ForeignKey(
        DocumentTemplate, verbose_name="modèle", on_delete=models.CASCADE, related_name="versions"
    )
    number = models.PositiveIntegerField("numéro")
    zones = models.JSONField("zones")

    class Meta:
        verbose_name = "version d'un modèle"
        verbose_name_plural = "versions des modèles"
        ordering = ["-number"]
        constraints = [
            models.UniqueConstraint(
                fields=["template", "number"], name="templateversion_number_unique"
            )
        ]

    def __str__(self):
        return f"{self.template} – version {self.number}"
