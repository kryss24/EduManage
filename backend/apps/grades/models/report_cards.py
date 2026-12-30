"""Bulletins : résultats figés à la publication."""

from django.core.validators import MaxValueValidator
from django.db import models
from django.db.models import F, Q

from apps.core.models import ImmutableMixin, TenantModel


def _mark(label: str):
    return models.DecimalField(
        label, max_digits=4, decimal_places=2, validators=[MaxValueValidator(20)]
    )


class ReportCard(ImmutableMixin, TenantModel):
    """Résultats d'un élève pour une séquence, tels que publiés.

    Copie volontaire : ni un coefficient, ni le barème, ni la note de passage
    modifiés ensuite ne changent un bulletin publié.
    """

    student = models.ForeignKey(
        "academics.Student",
        verbose_name="élève",
        on_delete=models.PROTECT,
        related_name="report_cards",
    )
    classroom = models.ForeignKey(
        "academics.Classroom",
        verbose_name="classe",
        on_delete=models.PROTECT,
        related_name="report_cards",
    )
    sequence = models.ForeignKey(
        "academics.Sequence",
        verbose_name="séquence",
        on_delete=models.PROTECT,
        related_name="report_cards",
    )
    average = _mark("moyenne")
    class_average = _mark("moyenne de la classe")
    rank = models.PositiveSmallIntegerField("rang")
    class_size = models.PositiveSmallIntegerField("effectif")
    appreciation = models.CharField("appréciation", max_length=100)
    pass_threshold = _mark("note de passage")
    published_at = models.DateTimeField("publié le")
    # Vides ensemble : aucun appel n'a été fait dans la classe pendant la séquence.
    absent_minutes = models.PositiveIntegerField("minutes d'absence", null=True, blank=True)
    unjustified_minutes = models.PositiveIntegerField(
        "minutes d'absence non justifiées", null=True, blank=True
    )
    late_count = models.PositiveSmallIntegerField("retards", null=True, blank=True)
    template_version = models.ForeignKey(
        "reports.TemplateVersion",
        verbose_name="modèle de l'école",
        on_delete=models.PROTECT,
        null=True,  # vide : bulletin d'EduManage
        blank=True,
        related_name="report_cards",
    )

    class Meta:
        verbose_name = "bulletin"
        verbose_name_plural = "bulletins"
        ordering = ["sequence", "classroom", "rank"]
        constraints = [
            models.UniqueConstraint(
                fields=["student", "sequence"], name="reportcard_student_sequence_unique"
            ),
            models.CheckConstraint(
                condition=Q(rank__gte=1, rank__lte=F("class_size")), name="reportcard_rank_range"
            ),
            models.CheckConstraint(
                condition=Q(average__gte=0, average__lte=20), name="reportcard_average_range"
            ),
        ]
        indexes = [models.Index(fields=["classroom", "sequence"], name="reportcard_class_seq_idx")]

    def __str__(self):
        return f"{self.student} – {self.sequence} – {self.average}/20"


class ReportCardLine(ImmutableMixin, TenantModel):
    """Une matière du bulletin, avec son nom et son coefficient du moment."""

    report_card = models.ForeignKey(
        ReportCard, verbose_name="bulletin", on_delete=models.PROTECT, related_name="lines"
    )
    subject = models.ForeignKey(
        "academics.Subject",
        verbose_name="matière",
        on_delete=models.PROTECT,
        related_name="report_card_lines",
    )
    subject_name = models.CharField("nom de la matière", max_length=100)
    teacher_name = models.CharField("enseignant", max_length=310)
    coefficient = models.PositiveSmallIntegerField("coefficient")
    value = _mark("note")
    class_average = _mark("moyenne de la classe")
    # Vide pour les bulletins publiés avant l'ajout de ce champ.
    appreciation = models.CharField(
        "appréciation", max_length=100, blank=True, default="", db_default=""
    )

    class Meta:
        verbose_name = "matière d'un bulletin"
        verbose_name_plural = "matières des bulletins"
        ordering = ["subject_name"]
        constraints = [
            models.UniqueConstraint(fields=["report_card", "subject"], name="reportcardline_unique")
        ]

    def __str__(self):
        return f"{self.subject_name} – {self.value}/20"
