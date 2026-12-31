"""Appels terminés, élèves absents ou en retard, corrections et justifications."""

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import F, Q

from apps.core.models import ImmutableMixin, TenantModel

MAX_PROOF_BYTES = 400 * 1024


class Doubt(models.TextChoices):
    """Enregistré sans réseau, avec l'heure d'un téléphone."""

    CLOCK = "CLOCK", "Heure du téléphone à vérifier"
    LATE = "LATE", "Reçu plus de 48 h après"


class RollCall(TenantModel):
    """Appel terminé, pour un cours ou une demi-journée.

    Le cours est recopié : l'emploi du temps peut changer ensuite sans toucher au passé.
    """

    classroom = models.ForeignKey(
        "academics.Classroom",
        verbose_name="classe",
        on_delete=models.PROTECT,
        related_name="roll_calls",
    )
    date = models.DateField("date")
    start_time = models.TimeField("début")
    end_time = models.TimeField("fin")
    label = models.CharField("cours", max_length=100)
    minutes = models.PositiveSmallIntegerField(
        "minutes de cours", validators=[MinValueValidator(1)]
    )
    pupil_count = models.PositiveSmallIntegerField("élèves appelés")
    done_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="fait par",
        on_delete=models.PROTECT,
        related_name="+",
    )
    noted_at = models.DateTimeField("heure du téléphone, sans réseau", null=True, blank=True)
    doubt = models.CharField(
        "à vérifier", max_length=5, choices=Doubt.choices, blank=True, db_default=""
    )

    class Meta:
        verbose_name = "appel"
        verbose_name_plural = "appels"
        ordering = ["date", "start_time", "classroom__name"]
        constraints = [
            models.UniqueConstraint(
                fields=["classroom", "date", "start_time"], name="rollcall_slot_unique"
            ),
            models.CheckConstraint(
                condition=Q(end_time__gt=F("start_time")), name="rollcall_end_after_start"
            ),
        ]
        indexes = [models.Index(fields=["school", "date"], name="rollcall_school_date_idx")]

    def __str__(self):
        return f"{self.classroom} – {self.date} {self.start_time:%H:%M}"


class Mark(models.TextChoices):
    PRESENT = "PRESENT", "Présent"
    ABSENT = "ABSENT", "Absent"
    LATE = "LATE", "En retard"


def _late_minutes_match(status: str, minutes: str) -> Q:
    late = Q(**{status: Mark.LATE, f"{minutes}__gte": 1})
    return late | (~Q(**{status: Mark.LATE}) & Q(**{minutes: 0}))


class Absence(TenantModel):
    """Un élève absent ou en retard à un appel. Sans ligne, il était présent."""

    roll_call = models.ForeignKey(
        RollCall, verbose_name="appel", on_delete=models.PROTECT, related_name="absences"
    )
    student = models.ForeignKey(
        "academics.Student",
        verbose_name="élève",
        on_delete=models.PROTECT,
        related_name="absences",
    )
    status = models.CharField("relevé", max_length=7, choices=Mark.choices)
    late_minutes = models.PositiveSmallIntegerField("minutes de retard", default=0)

    class Meta:
        verbose_name = "absence ou retard"
        verbose_name_plural = "absences et retards"
        ordering = ["-roll_call__date", "roll_call__start_time"]
        constraints = [
            models.UniqueConstraint(fields=["roll_call", "student"], name="absence_unique"),
            models.CheckConstraint(
                condition=Q(status__in=[Mark.ABSENT, Mark.LATE]), name="absence_status_allowed"
            ),
            models.CheckConstraint(
                condition=_late_minutes_match("status", "late_minutes"),
                name="absence_minutes_match_status",
            ),
        ]

    def __str__(self):
        return f"{self.student} – {self.get_status_display()}"


class RollCallCorrection(ImmutableMixin, TenantModel):
    """Ce qu'une correction a changé pour un élève ; l'ancienne valeur reste lisible."""

    roll_call = models.ForeignKey(
        RollCall, verbose_name="appel", on_delete=models.PROTECT, related_name="corrections"
    )
    student = models.ForeignKey(
        "academics.Student", verbose_name="élève", on_delete=models.PROTECT, related_name="+"
    )
    old_status = models.CharField("avant", max_length=7, choices=Mark.choices)
    old_minutes = models.PositiveSmallIntegerField("retard avant", default=0)
    new_status = models.CharField("après", max_length=7, choices=Mark.choices)
    new_minutes = models.PositiveSmallIntegerField("retard après", default=0)
    reason = models.CharField("motif", max_length=200)
    corrected_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="corrigé par",
        on_delete=models.PROTECT,
        related_name="+",
    )

    class Meta:
        verbose_name = "correction d'appel"
        verbose_name_plural = "corrections d'appel"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.student} : {self.old_status} → {self.new_status}"


class Justification(TenantModel):
    """Motif d'absence d'un élève pour une période, donné par la direction ou un parent."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "En attente"
        ACCEPTED = "ACCEPTED", "Acceptée"
        REFUSED = "REFUSED", "Refusée"

    student = models.ForeignKey(
        "academics.Student",
        verbose_name="élève",
        on_delete=models.PROTECT,
        related_name="justifications",
    )
    start_date = models.DateField("du")
    end_date = models.DateField("au")
    reason = models.CharField("motif", max_length=200)
    status = models.CharField("état", max_length=8, choices=Status.choices, default=Status.PENDING)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="donné par",
        on_delete=models.PROTECT,
        related_name="+",
    )
    from_parent = models.BooleanField("proposé par un parent", default=False)
    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="décidé par",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
    )
    decided_at = models.DateTimeField("décidé le", null=True, blank=True)
    answer = models.CharField("réponse de l'école", max_length=200, blank=True)

    class Meta:
        verbose_name = "justification"
        verbose_name_plural = "justifications"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=Q(end_date__gte=F("start_date")), name="justification_end_after_start"
            ),
            models.CheckConstraint(
                condition=Q(status="PENDING", decided_at__isnull=True)
                | (~Q(status="PENDING") & Q(decided_at__isnull=False)),
                name="justification_decision_dated",
            ),
        ]
        indexes = [models.Index(fields=["student", "start_date"], name="justification_student_idx")]

    def __str__(self):
        return f"{self.student} – du {self.start_date} au {self.end_date}"


class JustificationProof(TenantModel):
    """Photo du justificatif, ré-encodée. À part : une liste ne la charge jamais."""

    justification = models.OneToOneField(
        Justification, verbose_name="justification", on_delete=models.CASCADE, related_name="proof"
    )
    data = models.BinaryField("image")
    byte_size = models.PositiveIntegerField("taille en octets")
    sha256 = models.CharField("empreinte SHA-256", max_length=64)

    class Meta:
        verbose_name = "pièce jointe"
        verbose_name_plural = "pièces jointes"
        constraints = [
            models.CheckConstraint(
                condition=Q(byte_size__gte=1, byte_size__lte=MAX_PROOF_BYTES),
                name="justificationproof_size_range",
            )
        ]

    def __str__(self):
        return f"Pièce jointe – {self.justification}"
