"""Tableaux d'honneur d'une classe."""

from django.conf import settings
from django.core.validators import MaxValueValidator
from django.db import models
from django.db.models import Q

from apps.core.models import TenantModel

_SEQUENCES = range(1, 7)


class HonorPeriod(models.TextChoices):
    """Période récompensée, avec les séquences qu'elle demande."""

    S1 = "S1", "Séquence 1"
    S2 = "S2", "Séquence 2"
    S3 = "S3", "Séquence 3"
    S4 = "S4", "Séquence 4"
    S5 = "S5", "Séquence 5"
    S6 = "S6", "Séquence 6"
    T1 = "T1", "Trimestre 1"
    T2 = "T2", "Trimestre 2"
    T3 = "T3", "Trimestre 3"
    YEAR = "AN", "Année"

    @property
    def sequence_numbers(self) -> list[int]:
        if self == HonorPeriod.YEAR:
            return list(_SEQUENCES)
        number = int(self.value[1])
        return [number] if self.value[0] == "S" else [2 * number - 1, 2 * number]

    @property
    def in_a_sentence(self) -> str:
        if self == HonorPeriod.YEAR:
            return "sur l'année"
        return f"{'à la' if self.value[0] == 'S' else 'au'} {self.label.lower()}"


class HonorRoll(TenantModel):
    """Liste ouverte pour une classe et une période.

    Les élèves se déduisent des bulletins, qui ne changent plus. La moyenne minimale est
    copiée : un réglage modifié ensuite ne change pas une liste déjà créée.
    """

    classroom = models.ForeignKey(
        "academics.Classroom",
        verbose_name="classe",
        on_delete=models.PROTECT,
        related_name="honor_rolls",
    )
    period = models.CharField("période", max_length=2, choices=HonorPeriod.choices)
    min_average = models.DecimalField(
        "moyenne minimale", max_digits=4, decimal_places=2, validators=[MaxValueValidator(20)]
    )

    class Meta:
        verbose_name = "tableau d'honneur"
        verbose_name_plural = "tableaux d'honneur"
        ordering = ["classroom", "period"]
        constraints = [
            models.UniqueConstraint(fields=["classroom", "period"], name="honorroll_unique"),
            models.CheckConstraint(
                condition=Q(min_average__gte=0, min_average__lte=20), name="honorroll_average_range"
            ),
        ]

    def __str__(self):
        return f"{self.classroom} – {self.get_period_display()}"


class HonorRollRemoval(TenantModel):
    """Élève retiré par la direction ; la ligne disparaît s'il est remis au tableau."""

    honor_roll = models.ForeignKey(
        HonorRoll,
        verbose_name="tableau d'honneur",
        on_delete=models.PROTECT,
        related_name="removals",
    )
    student = models.ForeignKey(
        "academics.Student",
        verbose_name="élève",
        on_delete=models.PROTECT,
        related_name="honor_roll_removals",
    )
    reason = models.CharField("motif", max_length=200)
    removed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="retiré par",
        on_delete=models.PROTECT,
        related_name="+",
    )

    class Meta:
        verbose_name = "retrait d'un tableau d'honneur"
        verbose_name_plural = "retraits des tableaux d'honneur"
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["honor_roll", "student"], name="honorrollremoval_unique"
            )
        ]

    def __str__(self):
        return f"{self.student} – {self.honor_roll}"
