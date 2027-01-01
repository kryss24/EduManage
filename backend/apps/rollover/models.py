"""Préparation de l'année suivante, décisions par élève et postes à pourvoir."""

from django.conf import settings
from django.core.serializers.json import DjangoJSONEncoder
from django.db import models
from django.db.models import Q

from apps.academics.models import LanguageSection
from apps.core.models import TenantModel


class YearPlan(TenantModel):
    """Réponses de l'assistant. L'année n'existe qu'une fois `year` rempli."""

    source_year = models.ForeignKey(
        "academics.AcademicYear",
        verbose_name="année de départ",
        on_delete=models.PROTECT,
        related_name="next_plans",
    )
    year = models.OneToOneField(
        "academics.AcademicYear",
        verbose_name="année créée",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="plan",
    )
    step = models.PositiveSmallIntegerField("étape", default=1)
    answers = models.JSONField("réponses", encoder=DjangoJSONEncoder)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="commencée par",
        on_delete=models.PROTECT,
        related_name="+",
    )

    class Meta:
        verbose_name = "préparation d'année"
        verbose_name_plural = "préparations d'année"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["school"], condition=Q(year__isnull=True), name="yearplan_one_draft"
            ),
            models.CheckConstraint(
                condition=Q(step__gte=1, step__lte=6), name="yearplan_step_range"
            ),
        ]

    def __str__(self):
        return f"{self.answers.get('label', '')} ({self.school.name})"


class Outcome(models.TextChoices):
    ADMITTED = "ADMITTED", "Admis"
    REPEATS = "REPEATS", "Redouble"
    LEAVES = "LEAVES", "Quitte l'école"
    UNDECIDED = "UNDECIDED", "À décider"


class PupilDecision(TenantModel):
    """Choix de la direction pour un élève ; sans ligne, la règle de l'école s'applique.

    Une fois l'élève réinscrit, la ligne garde la décision prise.
    """

    plan = models.ForeignKey(
        YearPlan, verbose_name="préparation", on_delete=models.CASCADE, related_name="decisions"
    )
    student = models.ForeignKey(
        "academics.Student",
        verbose_name="élève",
        on_delete=models.CASCADE,
        related_name="year_decisions",
    )
    outcome = models.CharField("décision", max_length=9, choices=Outcome.choices)
    # Clé d'une classe de la préparation ; l'identifiant de la classe une fois l'année créée.
    target = models.CharField("classe suivante", max_length=36, blank=True)
    reason = models.CharField("motif", max_length=200, blank=True)

    class Meta:
        verbose_name = "décision de passage"
        verbose_name_plural = "décisions de passage"
        ordering = ["student"]
        constraints = [
            models.UniqueConstraint(fields=["plan", "student"], name="pupildecision_unique"),
        ]

    def __str__(self):
        return f"{self.student} – {self.get_outcome_display()}"


class VacantPost(TenantModel):
    """Matières et cours qui attendent un enseignant dans une classe recopiée."""

    classroom = models.ForeignKey(
        "academics.Classroom",
        verbose_name="classe",
        on_delete=models.CASCADE,
        related_name="vacant_posts",
    )
    source = models.ForeignKey(
        "academics.Classroom",
        verbose_name="classe recopiée",
        on_delete=models.CASCADE,
        related_name="+",
    )
    section = models.CharField(
        "section linguistique", max_length=2, choices=LanguageSection.choices
    )
    with_lessons = models.BooleanField("avec l'emploi du temps")

    class Meta:
        verbose_name = "poste à pourvoir"
        verbose_name_plural = "postes à pourvoir"
        ordering = ["classroom", "section"]
        constraints = [
            models.UniqueConstraint(fields=["classroom", "section"], name="vacantpost_unique"),
        ]

    def __str__(self):
        return f"{self.classroom} – {self.get_section_display()}"
