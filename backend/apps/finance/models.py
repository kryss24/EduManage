"""Pension d'une classe et ses tranches. Montants : entiers, en FCFA."""

from django.db import models
from django.db.models import Q

from apps.core.models import TenantModel


class FeeConfig(TenantModel):
    """Pension demandée à chaque élève d'une classe, pour l'année de la classe.

    Une classe n'appartient qu'à une année : une pension par classe vaut donc
    une pension par classe et par année.
    """

    classroom = models.OneToOneField(
        "academics.Classroom",
        verbose_name="classe",
        on_delete=models.PROTECT,
        related_name="fee_config",
    )
    academic_year = models.ForeignKey(
        "academics.AcademicYear",
        verbose_name="année scolaire",
        on_delete=models.PROTECT,
        related_name="fee_configs",
    )
    total_amount = models.PositiveIntegerField("montant par élève (FCFA)")

    class Meta:
        verbose_name = "pension"
        verbose_name_plural = "pensions"
        ordering = ["academic_year", "classroom"]
        constraints = [
            models.CheckConstraint(
                condition=Q(total_amount__gt=0), name="feeconfig_total_amount_positive"
            ),
        ]

    def save(self, *args, **kwargs):
        if self.classroom_id:
            self.academic_year_id = self.classroom.academic_year_id
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.classroom} : {self.total_amount} FCFA"


class FeeInstallment(TenantModel):
    """Tranche d'une pension. La somme des tranches, égale au total, et l'ordre
    des échéances sont garantis par les services."""

    fee_config = models.ForeignKey(
        "FeeConfig", verbose_name="pension", on_delete=models.CASCADE, related_name="installments"
    )
    order = models.PositiveSmallIntegerField("ordre")
    label = models.CharField("libellé", max_length=100)
    amount = models.PositiveIntegerField("montant (FCFA)")
    due_date = models.DateField("échéance")

    class Meta:
        verbose_name = "tranche"
        verbose_name_plural = "tranches"
        ordering = ["fee_config", "order"]
        constraints = [
            models.UniqueConstraint(
                fields=["fee_config", "order"], name="feeinstallment_config_order_unique"
            ),
            models.CheckConstraint(condition=Q(order__gte=1), name="feeinstallment_order_min_1"),
            models.CheckConstraint(
                condition=Q(amount__gt=0), name="feeinstallment_amount_positive"
            ),
        ]

    def __str__(self):
        return f"{self.order}. {self.label} ({self.amount} FCFA)"
