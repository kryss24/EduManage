"""Structure de l'école : niveaux et classes."""

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q

from apps.core.models import TenantModel


class Level(TenantModel):
    name = models.CharField("nom", max_length=50)
    order = models.PositiveSmallIntegerField("ordre")

    class Meta:
        verbose_name = "niveau"
        verbose_name_plural = "niveaux"
        ordering = ["school", "order"]
        constraints = [
            models.UniqueConstraint(fields=["school", "name"], name="level_school_name_unique"),
            models.UniqueConstraint(fields=["school", "order"], name="level_school_order_unique"),
        ]

    def __str__(self):
        return self.name


class Classroom(TenantModel):
    academic_year = models.ForeignKey(
        "AcademicYear",
        verbose_name="année scolaire",
        on_delete=models.PROTECT,
        related_name="classrooms",
    )
    level = models.ForeignKey(
        "Level", verbose_name="niveau", on_delete=models.PROTECT, related_name="classrooms"
    )
    name = models.CharField("nom", max_length=50)
    capacity = models.PositiveSmallIntegerField(
        "capacité", null=True, blank=True, validators=[MinValueValidator(1)]
    )
    # Vide : la moyenne minimale de l'école (`SchoolSettings`).
    honor_roll_min_average = models.DecimalField(
        "moyenne minimale du tableau d'honneur",
        max_digits=4,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(20)],
    )

    class Meta:
        verbose_name = "classe"
        verbose_name_plural = "classes"
        ordering = ["academic_year", "level__order", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["academic_year", "name"], name="classroom_academic_year_name_unique"
            ),
            models.CheckConstraint(
                condition=Q(capacity__isnull=True) | Q(capacity__gte=1),
                name="classroom_capacity_min_1",
            ),
            models.CheckConstraint(
                condition=Q(honor_roll_min_average__isnull=True)
                | Q(honor_roll_min_average__gte=0, honor_roll_min_average__lte=20),
                name="classroom_honor_roll_range",
            ),
        ]

    def __str__(self):
        return f"{self.name} ({self.academic_year.label})"
