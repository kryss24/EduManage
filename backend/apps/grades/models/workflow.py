"""Validation des notes, par classe et par séquence."""

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q

from apps.core.models import ImmutableMixin, TenantModel


class WorkflowStatus(models.TextChoices):
    OPEN = "OPEN", "Ouverte"
    SUBMITTED = "SUBMITTED", "Soumise"
    VALIDATED = "VALIDATED", "Validée"
    PUBLISHED = "PUBLISHED", "Publiée"


def _actor(label: str, related_name: str):
    return models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name=label,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name=related_name,
    )


class ClassroomSequence(TenantModel):
    """État des notes d'une classe pour une séquence. Sans ligne : `OPEN`."""

    classroom = models.ForeignKey(
        "academics.Classroom",
        verbose_name="classe",
        on_delete=models.PROTECT,
        related_name="grade_states",
    )
    sequence = models.ForeignKey(
        "academics.Sequence",
        verbose_name="séquence",
        on_delete=models.PROTECT,
        related_name="grade_states",
    )
    status = models.CharField(
        "statut", max_length=10, choices=WorkflowStatus.choices, default=WorkflowStatus.OPEN
    )
    submitted_by = _actor("soumise par", "+")
    submitted_at = models.DateTimeField("soumise le", null=True, blank=True)
    validated_by = _actor("validée par", "+")
    validated_at = models.DateTimeField("validée le", null=True, blank=True)
    published_by = _actor("publiée par", "+")
    published_at = models.DateTimeField("publiée le", null=True, blank=True)
    last_return_comment = models.CharField("dernier motif de renvoi", max_length=500, blank=True)

    class Meta:
        verbose_name = "état des notes d'une classe"
        verbose_name_plural = "états des notes des classes"
        constraints = [
            models.UniqueConstraint(
                fields=["classroom", "sequence"], name="classroomsequence_unique"
            ),
            models.CheckConstraint(
                condition=Q(status="PUBLISHED", published_at__isnull=False)
                | (~Q(status="PUBLISHED") & Q(published_at__isnull=True)),
                name="classroomsequence_published_at_consistent",
            ),
        ]

    def clean(self):
        super().clean()
        if self.sequence.academic_year_id != self.classroom.academic_year_id:
            raise ValidationError({"sequence": "La séquence doit être de l'année de la classe."})

    def __str__(self):
        return f"{self.classroom} – {self.sequence} – {self.get_status_display()}"


class GradeWorkflowEvent(ImmutableMixin, TenantModel):
    """Historique : une ligne par transition, jamais modifiée."""

    class Action(models.TextChoices):
        SUBMITTED = "SUBMITTED", "Soumission"
        VALIDATED = "VALIDATED", "Validation"
        RETURNED = "RETURNED", "Renvoi"
        PUBLISHED = "PUBLISHED", "Publication"

    classroom_sequence = models.ForeignKey(
        ClassroomSequence, verbose_name="état", on_delete=models.PROTECT, related_name="events"
    )
    action = models.CharField("action", max_length=10, choices=Action.choices)
    from_status = models.CharField("statut avant", max_length=10, choices=WorkflowStatus.choices)
    to_status = models.CharField("statut après", max_length=10, choices=WorkflowStatus.choices)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, verbose_name="auteur", on_delete=models.PROTECT, related_name="+"
    )
    comment = models.CharField("commentaire", max_length=500, blank=True)
    occurred_at = models.DateTimeField("date")
    # Figé à la validation : l'enseignant de la matière peut changer ensuite.
    own_grades = models.BooleanField(
        "validait ses propres notes", default=False, db_default=False, editable=False
    )

    class Meta:
        verbose_name = "étape de validation"
        verbose_name_plural = "étapes de validation"
        ordering = ["occurred_at", "created_at"]

    def __str__(self):
        return f"{self.get_action_display()} – {self.classroom_sequence}"
