"""Heures des vacataires, corrections, retenues et détail d'un salaire versé.

Une ligne dont `salary` est rempli a été réglée avec ce versement : elle ne change plus.
"""

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import F, Q

from apps.core.models import TenantModel


class HourStatus(models.TextChoices):
    PENDING = "PENDING", "À valider"
    VALIDATED = "VALIDATED", "Validée"
    REJECTED = "REJECTED", "Rejetée"
    NOT_COUNTED = "NOT_COUNTED", "Non comptée"


class Cause(models.TextChoices):
    """Pourquoi un cours n'est pas proposé à la validation."""

    BEFORE_START = "BEFORE_START", "Le pointage n'était pas encore en route."
    NO_CHECK_IN = "NO_CHECK_IN", "Aucun pointage."
    ABSENT = "ABSENT", "Enseignant noté absent."
    TOO_LATE = "TOO_LATE", "Arrivée trop tardive."
    NO_ROLL_CALL = "NO_ROLL_CALL", "L'appel n'a pas été terminé."


def _salary_link(name: str) -> models.ForeignKey:
    return models.ForeignKey(
        "finance.SalaryPayment",
        verbose_name="réglée avec",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name=name,
    )


def _author(label: str, **options) -> models.ForeignKey:
    return models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name=label,
        on_delete=models.PROTECT,
        related_name="+",
        **options,
    )


class TeachingHour(TenantModel):
    """Un cours passé d'un vacataire, recopié de l'emploi du temps qui peut changer ensuite.

    Tant que personne n'a décidé, l'état suit le pointage et l'appel (`apps.payroll.hours`).
    """

    teacher = models.ForeignKey(
        "academics.Teacher",
        verbose_name="enseignant",
        on_delete=models.PROTECT,
        related_name="teaching_hours",
    )
    entry = models.ForeignKey(
        "scheduling.TimetableEntry",
        verbose_name="cours de la semaine",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    classroom = models.ForeignKey(
        "academics.Classroom",
        verbose_name="classe",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    date = models.DateField("date")
    start_time = models.TimeField("début")
    end_time = models.TimeField("fin")
    minutes = models.PositiveSmallIntegerField("minutes", validators=[MinValueValidator(1)])
    subject_name = models.CharField("matière", max_length=100)
    classroom_name = models.CharField("nom de la classe", max_length=100)
    room_name = models.CharField("salle", max_length=50, blank=True)
    status = models.CharField("état", max_length=11, choices=HourStatus.choices)
    cause = models.CharField("cause", max_length=12, choices=Cause.choices, blank=True)
    reason = models.CharField("motif du rejet", max_length=200, blank=True)
    decided_by = _author("décidé par", null=True, blank=True)
    decided_at = models.DateTimeField("décidé le", null=True, blank=True)
    salary = _salary_link("hours")

    class Meta:
        verbose_name = "heure de cours"
        verbose_name_plural = "heures de cours"
        ordering = ["date", "start_time"]
        constraints = [
            models.UniqueConstraint(
                fields=["teacher", "date", "start_time"], name="teachinghour_slot_unique"
            ),
            models.CheckConstraint(
                condition=Q(end_time__gt=F("start_time")), name="teachinghour_end_after_start"
            ),
            models.CheckConstraint(
                condition=Q(status__in=["PENDING", "NOT_COUNTED"], decided_at__isnull=True)
                | Q(status__in=["VALIDATED", "REJECTED"], decided_at__isnull=False),
                name="teachinghour_decision_dated",
            ),
            models.CheckConstraint(
                condition=~Q(status="REJECTED") | ~Q(reason=""),
                name="teachinghour_rejection_has_reason",
            ),
        ]
        indexes = [models.Index(fields=["school", "date"], name="teachinghour_school_date_idx")]

    def __str__(self):
        return f"{self.teacher} – {self.date} {self.start_time:%H:%M}"


class HourCorrection(TenantModel):
    """Erreur sur une heure déjà réglée, ajoutée ou retirée au versement suivant."""

    hour = models.OneToOneField(
        TeachingHour, verbose_name="heure", on_delete=models.PROTECT, related_name="correction"
    )
    minutes = models.SmallIntegerField("minutes", help_text="Négatif : heures payées en trop.")
    rate = models.PositiveIntegerField("taux horaire payé (FCFA)")
    reason = models.CharField("motif", max_length=200)
    created_by = _author("corrigé par")
    salary = _salary_link("hour_corrections")

    class Meta:
        verbose_name = "correction d'heure"
        verbose_name_plural = "corrections d'heure"
        ordering = ["hour__date", "hour__start_time"]
        constraints = [
            models.CheckConstraint(condition=~Q(minutes=0), name="hourcorrection_not_empty")
        ]

    def __str__(self):
        return f"{self.hour} : {self.minutes:+d} min"


class Deduction(TenantModel):
    """Décision de la direction sur les cours non faits d'un permanent. 0 : rien à retenir."""

    teacher = models.ForeignKey(
        "academics.Teacher",
        verbose_name="enseignant",
        on_delete=models.PROTECT,
        related_name="deductions",
    )
    month = models.DateField("mois", help_text="Premier jour du mois.")
    amount = models.PositiveIntegerField("montant retenu (FCFA)")
    reason = models.CharField("motif", max_length=200, blank=True)
    decided_by = _author("décidé par")
    salary = _salary_link("deductions")

    class Meta:
        verbose_name = "retenue"
        verbose_name_plural = "retenues"
        ordering = ["-month"]
        constraints = [
            models.UniqueConstraint(fields=["teacher", "month"], name="deduction_month_unique"),
            models.CheckConstraint(condition=Q(month__day=1), name="deduction_month_first_day"),
            models.CheckConstraint(
                condition=Q(amount=0) | ~Q(reason=""), name="deduction_has_reason"
            ),
        ]

    def __str__(self):
        return f"{self.teacher} – {self.month:%Y-%m} : {self.amount}"


class LineKind(models.TextChoices):
    HOURS = "HOURS", "Heures du mois"
    LATE_HOURS = "LATE_HOURS", "Heures d'un mois déjà payé"
    CORRECTION = "CORRECTION", "Correction"
    SALARY = "SALARY", "Salaire mensuel"
    DEDUCTION = "DEDUCTION", "Retenue"
    ADJUSTMENT = "ADJUSTMENT", "Ajustement"


class SalaryLine(TenantModel):
    """Détail d'un versement, écrit une fois : la somme des lignes est le montant payé."""

    payment = models.ForeignKey(
        "finance.SalaryPayment",
        verbose_name="versement",
        on_delete=models.CASCADE,
        related_name="lines",
    )
    position = models.PositiveSmallIntegerField("rang")
    kind = models.CharField("sorte", max_length=10, choices=LineKind.choices)
    label = models.CharField("libellé", max_length=300)
    minutes = models.IntegerField("minutes", null=True, blank=True)
    rate = models.PositiveIntegerField("taux horaire (FCFA)", null=True, blank=True)
    amount = models.IntegerField("montant (FCFA)")

    class Meta:
        verbose_name = "ligne de salaire"
        verbose_name_plural = "lignes de salaire"
        ordering = ["position"]
        constraints = [
            models.UniqueConstraint(fields=["payment", "position"], name="salaryline_unique")
        ]

    def __str__(self):
        return f"{self.label} : {self.amount}"
