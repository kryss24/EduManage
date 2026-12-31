"""Arrivées des enseignants, corrections de la direction et téléphones liés."""

from django.conf import settings
from django.db import models
from django.db.models import F, Q

from apps.attendance.models import Doubt
from apps.core.models import ImmutableMixin, TenantModel


class Arrival(models.TextChoices):
    PRESENT = "PRESENT", "Présent"
    ABSENT = "ABSENT", "Absent"


def _time_matches(status: str, arrived_at: str) -> Q:
    present = Q(**{status: Arrival.PRESENT, f"{arrived_at}__isnull": False})
    return present | (~Q(**{status: Arrival.PRESENT}) & Q(**{f"{arrived_at}__isnull": True}))


class CheckIn(TenantModel):
    """Arrivée notée pour un cours ou une demi-journée. Sans ligne : pas de pointage.

    Les heures et la salle prévues sont recopiées : l'emploi du temps peut changer
    ensuite sans toucher au passé.
    """

    teacher = models.ForeignKey(
        "academics.Teacher",
        verbose_name="enseignant",
        on_delete=models.PROTECT,
        related_name="check_ins",
    )
    date = models.DateField("date")
    start_time = models.TimeField("début prévu")
    end_time = models.TimeField("fin prévue")
    label = models.CharField("cours", max_length=100)
    expected_room = models.CharField("salle prévue", max_length=50, blank=True)
    status = models.CharField("état", max_length=7, choices=Arrival.choices)
    arrived_at = models.TimeField("arrivée", null=True, blank=True)
    late_minutes = models.PositiveSmallIntegerField("minutes de retard", default=0)
    scanned_room = models.CharField("salle scannée", max_length=50, blank=True)
    wrong_room = models.BooleanField("dans une autre salle", default=False)
    noted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="noté par la direction",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
    )
    reason = models.CharField("motif", max_length=200, blank=True)
    offline = models.BooleanField("scannée sans réseau", default=False, db_default=False)
    doubt = models.CharField(
        "à vérifier", max_length=5, choices=Doubt.choices, blank=True, db_default=""
    )

    class Meta:
        verbose_name = "arrivée"
        verbose_name_plural = "arrivées"
        ordering = ["date", "start_time"]
        constraints = [
            models.UniqueConstraint(
                fields=["teacher", "date", "start_time"], name="checkin_slot_unique"
            ),
            models.CheckConstraint(
                condition=Q(end_time__gt=F("start_time")), name="checkin_end_after_start"
            ),
            models.CheckConstraint(
                condition=_time_matches("status", "arrived_at"), name="checkin_time_matches_status"
            ),
            models.CheckConstraint(
                condition=Q(status="PRESENT") | Q(late_minutes=0), name="checkin_absent_not_late"
            ),
            models.CheckConstraint(
                condition=Q(noted_by__isnull=True) | ~Q(reason=""), name="checkin_noted_has_reason"
            ),
        ]
        indexes = [models.Index(fields=["school", "date"], name="checkin_school_date_idx")]

    def __str__(self):
        return f"{self.teacher} – {self.date} {self.start_time:%H:%M}"


class CheckInCorrection(ImmutableMixin, TenantModel):
    """Ce que la direction a noté ou changé. `old_status` vide : pas de pointage avant."""

    check_in = models.ForeignKey(
        CheckIn, verbose_name="arrivée", on_delete=models.PROTECT, related_name="corrections"
    )
    old_status = models.CharField("avant", max_length=7, choices=Arrival.choices, blank=True)
    old_time = models.TimeField("arrivée avant", null=True, blank=True)
    new_status = models.CharField("après", max_length=7, choices=Arrival.choices)
    new_time = models.TimeField("arrivée après", null=True, blank=True)
    reason = models.CharField("motif", max_length=200)
    corrected_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="corrigé par",
        on_delete=models.PROTECT,
        related_name="+",
    )

    class Meta:
        verbose_name = "correction de pointage"
        verbose_name_plural = "corrections de pointage"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.check_in} : {self.old_status or 'rien'} → {self.new_status}"


class TeacherPhone(TenantModel):
    """Le seul téléphone avec lequel l'enseignant pointe dans cette école.

    Seule l'empreinte de son cookie est gardée. Délier, c'est supprimer la ligne.
    """

    teacher = models.OneToOneField(
        "academics.Teacher",
        verbose_name="enseignant",
        on_delete=models.CASCADE,
        related_name="phone_link",
    )
    fingerprint = models.CharField("empreinte SHA-256", max_length=64)
    name = models.CharField("appareil", max_length=50)

    class Meta:
        verbose_name = "téléphone lié"
        verbose_name_plural = "téléphones liés"
        constraints = [
            models.UniqueConstraint(
                fields=["school", "fingerprint"], name="teacherphone_school_unique"
            )
        ]

    def __str__(self):
        return f"{self.name} – {self.teacher}"
