"""Calendrier : années scolaires et séquences."""

from django.contrib.postgres.constraints import ExclusionConstraint
from django.contrib.postgres.fields import RangeBoundary, RangeOperators
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import F, Q

from apps.core.db import DateRange
from apps.core.models import TenantModel


class AcademicYear(TenantModel):
    label = models.CharField("libellé", max_length=20)
    start_date = models.DateField("date de début")
    end_date = models.DateField("date de fin")
    is_active = models.BooleanField("active", default=False)
    is_archived = models.BooleanField("archivée", default=False)
    # Rien n'est effacé : les impayés ne sont plus montrés aux parents.
    debts_waived = models.BooleanField("impayés plus réclamés", default=False, db_default=False)

    class Meta:
        verbose_name = "année scolaire"
        verbose_name_plural = "années scolaires"
        ordering = ["-start_date"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "label"], name="academicyear_school_label_unique"
            ),
            models.CheckConstraint(
                condition=Q(end_date__gt=F("start_date")), name="academicyear_end_after_start"
            ),
            models.CheckConstraint(
                condition=~Q(is_active=True, is_archived=True),
                name="academicyear_not_active_and_archived",
            ),
            models.UniqueConstraint(
                fields=["school"],
                condition=Q(is_active=True),
                name="academicyear_one_active_per_school",
            ),
            ExclusionConstraint(
                name="academicyear_no_date_overlap",
                expressions=[
                    ("school", RangeOperators.EQUAL),
                    (
                        DateRange(
                            "start_date",
                            "end_date",
                            RangeBoundary(inclusive_lower=True, inclusive_upper=True),
                        ),
                        RangeOperators.OVERLAPS,
                    ),
                ],
            ),
        ]

    @property
    def hides_debts(self) -> bool:
        """Choisi pendant la préparation, appliqué une fois l'année terminée."""
        return self.debts_waived and not self.is_active

    def __str__(self):
        return f"{self.label} ({self.school.name})"


class Sequence(TenantModel):
    academic_year = models.ForeignKey(
        "AcademicYear",
        verbose_name="année scolaire",
        on_delete=models.PROTECT,
        related_name="sequences",
    )
    number = models.PositiveSmallIntegerField("numéro")
    start_date = models.DateField("date de début")
    end_date = models.DateField("date de fin")

    class Meta:
        verbose_name = "séquence"
        verbose_name_plural = "séquences"
        ordering = ["academic_year", "number"]
        constraints = [
            models.UniqueConstraint(
                fields=["academic_year", "number"], name="sequence_academic_year_number_unique"
            ),
            models.CheckConstraint(
                condition=Q(number__gte=1, number__lte=6), name="sequence_number_range"
            ),
            models.CheckConstraint(
                condition=Q(end_date__gt=F("start_date")), name="sequence_end_after_start"
            ),
            ExclusionConstraint(
                name="sequence_no_date_overlap",
                expressions=[
                    ("academic_year", RangeOperators.EQUAL),
                    (
                        DateRange(
                            "start_date",
                            "end_date",
                            RangeBoundary(inclusive_lower=True, inclusive_upper=True),
                        ),
                        RangeOperators.OVERLAPS,
                    ),
                ],
            ),
        ]

    @property
    def trimester(self):
        return (self.number + 1) // 2

    def clean(self):
        super().clean()
        if self.academic_year_id and self.start_date and self.end_date:
            year = self.academic_year
            errors = {}
            if self.start_date < year.start_date:
                errors["start_date"] = "La date de début doit être comprise dans l'année scolaire."
            if self.end_date > year.end_date:
                errors["end_date"] = "La date de fin doit être comprise dans l'année scolaire."
            if errors:
                raise ValidationError(errors)

    def __str__(self):
        return f"Séquence {self.number} – {self.academic_year.label}"
