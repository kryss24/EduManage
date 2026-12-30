"""Emploi du temps : plages horaires, salles, cours de la semaine et changements ponctuels."""

import uuid

from django.conf import settings
from django.contrib.postgres.functions import RandomUUID
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import F, Q
from django.db.models.functions import Lower, Now
from django.utils import timezone

from apps.core.models import TenantModel


class Period(TenantModel):
    """Plage de la journée, la même chaque jour. Une pause ne reçoit pas de cours."""

    name = models.CharField("nom", max_length=50)
    start_time = models.TimeField("début")
    end_time = models.TimeField("fin")
    is_break = models.BooleanField("pause", default=False)

    class Meta:
        verbose_name = "plage horaire"
        verbose_name_plural = "plages horaires"
        ordering = ["start_time"]
        constraints = [
            models.UniqueConstraint(fields=["school", "start_time"], name="period_start_unique"),
            models.CheckConstraint(
                condition=Q(end_time__gt=F("start_time")),
                name="period_end_after_start",
                violation_error_message="La fin doit venir après le début.",
            ),
        ]

    def __str__(self):
        return self.name


class Room(TenantModel):
    name = models.CharField("nom", max_length=50)
    capacity = models.PositiveSmallIntegerField(
        "places", null=True, blank=True, validators=[MinValueValidator(1)]
    )
    is_active = models.BooleanField("active", default=True)
    # Ce que contient le QR affiché dans la salle : un tirage impossible à deviner.
    qr_token = models.UUIDField(
        "code du QR", default=uuid.uuid4, db_default=RandomUUID(), editable=False
    )
    qr_created_at = models.DateTimeField(
        "QR créé le", default=timezone.now, db_default=Now(), editable=False
    )

    class Meta:
        verbose_name = "salle"
        verbose_name_plural = "salles"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                "school",
                Lower("name"),
                name="room_school_name_ci_unique",
                violation_error_message="Une salle porte déjà ce nom.",
            ),
            models.CheckConstraint(
                condition=Q(capacity__isnull=True) | Q(capacity__gte=1), name="room_capacity_min_1"
            ),
        ]

    def __str__(self):
        return self.name


class TimetableEntry(TenantModel):
    """Cours donné chaque semaine.

    L'année et l'enseignant sont copiés de la classe et de la matière : la base peut
    ainsi refuser elle-même deux cours en même temps.
    """

    academic_year = models.ForeignKey(
        "academics.AcademicYear",
        verbose_name="année scolaire",
        on_delete=models.PROTECT,
        related_name="timetable_entries",
    )
    classroom = models.ForeignKey(
        "academics.Classroom",
        verbose_name="classe",
        on_delete=models.PROTECT,
        related_name="timetable_entries",
    )
    subject = models.ForeignKey(
        "academics.Subject",
        verbose_name="matière",
        on_delete=models.PROTECT,
        related_name="timetable_entries",
    )
    teacher = models.ForeignKey(
        "academics.Teacher",
        verbose_name="enseignant",
        on_delete=models.PROTECT,
        related_name="timetable_entries",
    )
    room = models.ForeignKey(
        Room,
        verbose_name="salle",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="timetable_entries",
    )
    day = models.PositiveSmallIntegerField(
        "jour",
        validators=[MinValueValidator(1), MaxValueValidator(7)],
        help_text="1 : lundi, 7 : dimanche.",
    )
    period = models.ForeignKey(
        Period,
        verbose_name="plage horaire",
        on_delete=models.PROTECT,
        related_name="timetable_entries",
    )

    class Meta:
        verbose_name = "cours"
        verbose_name_plural = "cours"
        ordering = ["day", "period__start_time"]
        constraints = [
            models.UniqueConstraint(
                fields=["classroom", "day", "period"], name="timetable_classroom_slot_unique"
            ),
            models.UniqueConstraint(
                fields=["academic_year", "teacher", "day", "period"],
                name="timetable_teacher_slot_unique",
            ),
            models.UniqueConstraint(
                fields=["academic_year", "room", "day", "period"],
                name="timetable_room_slot_unique",
            ),
            models.CheckConstraint(condition=Q(day__gte=1, day__lte=7), name="timetable_day_range"),
        ]

    def clean(self):
        super().clean()
        if self.subject_id and self.subject.classroom_id != self.classroom_id:
            raise ValidationError({"subject": "Cette matière n'est pas enseignée dans la classe."})

    def __str__(self):
        return f"{self.subject} – jour {self.day}, {self.period}"


class TimetableChange(TenantModel):
    """Ce qui change pour un cours à une seule date ; la semaine habituelle reste la même."""

    class Kind(models.TextChoices):
        CANCELLED = "CANCELLED", "Annulé"
        MOVED = "MOVED", "Déplacé"
        REPLACED = "REPLACED", "Enseignant remplacé"

    entry = models.ForeignKey(
        TimetableEntry, verbose_name="cours", on_delete=models.CASCADE, related_name="changes"
    )
    date = models.DateField("date du cours")
    kind = models.CharField("changement", max_length=9, choices=Kind.choices)
    substitute = models.ForeignKey(
        "academics.Teacher",
        verbose_name="remplaçant",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="timetable_substitutions",
    )
    new_date = models.DateField("nouvelle date", null=True, blank=True)
    new_period = models.ForeignKey(
        Period,
        verbose_name="nouvelle plage",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="timetable_changes",
    )
    new_room = models.ForeignKey(
        Room,
        verbose_name="nouvelle salle",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="timetable_changes",
    )
    reason = models.CharField("motif", max_length=200, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="décidé par",
        on_delete=models.PROTECT,
        related_name="+",
    )

    class Meta:
        verbose_name = "changement ponctuel"
        verbose_name_plural = "changements ponctuels"
        ordering = ["date", "created_at"]
        constraints = [
            models.UniqueConstraint(fields=["entry", "date"], name="timetablechange_unique"),
            models.CheckConstraint(
                condition=Q(
                    kind="CANCELLED",
                    substitute__isnull=True,
                    new_date__isnull=True,
                    new_period__isnull=True,
                    new_room__isnull=True,
                )
                | Q(
                    kind="MOVED",
                    substitute__isnull=True,
                    new_date__isnull=False,
                    new_period__isnull=False,
                )
                | Q(
                    kind="REPLACED",
                    substitute__isnull=False,
                    new_date__isnull=True,
                    new_period__isnull=True,
                    new_room__isnull=True,
                ),
                name="timetablechange_fields_match_kind",
            ),
        ]

    def __str__(self):
        return f"{self.get_kind_display()} – {self.date}"
