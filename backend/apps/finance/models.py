"""Pension d'une classe, paiements et reçus. Montants : entiers, en FCFA."""

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q

from apps.core.models import TenantModel
from apps.tenants.models import PaymentMethod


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


class NeverDeletedMixin:
    """Pièce comptable : elle s'annule, elle ne s'efface pas."""

    def delete(self, *args, **kwargs):
        raise ValidationError("Un paiement ou un reçu ne peut pas être supprimé.")


class Payment(NeverDeletedMixin, TenantModel):
    """Versement d'un élève sur une tranche.

    La classe et l'année sont celles de la tranche. Le plafond de la tranche et
    l'inscription de l'élève sont vérifiés par les services, sous verrou.
    """

    class Status(models.TextChoices):
        VALID = "VALID", "Valide"
        CANCELLED = "CANCELLED", "Annulé"

    student = models.ForeignKey(
        "academics.Student", verbose_name="élève", on_delete=models.PROTECT, related_name="payments"
    )
    installment = models.ForeignKey(
        "FeeInstallment", verbose_name="tranche", on_delete=models.PROTECT, related_name="payments"
    )
    amount = models.PositiveIntegerField("montant (FCFA)")
    payment_method = models.CharField(
        "mode de paiement", max_length=20, choices=PaymentMethod.choices
    )
    note = models.CharField("note", max_length=500, blank=True)
    paid_at = models.DateTimeField("payé le")
    cashier = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="encaissé par",
        on_delete=models.PROTECT,
        related_name="payments_recorded",
    )
    # Dernier garde-fou contre un doublon, sans limite de durée.
    idempotency_key = models.UUIDField("clé d'idempotence", null=True, blank=True)
    status = models.CharField("statut", max_length=10, choices=Status.choices, default=Status.VALID)
    cancelled_at = models.DateTimeField("annulé le", null=True, blank=True)
    cancelled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="annulé par",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="payments_cancelled",
    )
    cancel_reason = models.CharField("motif d'annulation", max_length=500, blank=True)

    class Meta:
        verbose_name = "paiement"
        verbose_name_plural = "paiements"
        ordering = ["-paid_at"]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="payment_amount_positive"),
            models.CheckConstraint(
                condition=Q(
                    status="VALID",
                    cancelled_at__isnull=True,
                    cancelled_by__isnull=True,
                    cancel_reason="",
                )
                | (
                    Q(
                        status="CANCELLED",
                        cancelled_at__isnull=False,
                        cancelled_by__isnull=False,
                    )
                    & ~Q(cancel_reason="")
                ),
                name="payment_cancellation_complete",
            ),
            models.UniqueConstraint(
                fields=["cashier", "idempotency_key"], name="payment_cashier_key_unique"
            ),
        ]
        indexes = [
            models.Index(fields=["school", "-paid_at"], name="payment_school_paid_at_idx"),
            models.Index(fields=["installment", "student"], name="payment_installment_stud_idx"),
        ]

    def __str__(self):
        return f"{self.amount} FCFA – {self.student}"


class Receipt(NeverDeletedMixin, TenantModel):
    """Reçu d'un paiement. Annulé quand son paiement l'est ; son numéro ne resert jamais."""

    payment = models.OneToOneField(
        "Payment", verbose_name="paiement", on_delete=models.PROTECT, related_name="receipt"
    )
    number = models.CharField("numéro", max_length=20)
    issued_at = models.DateTimeField("émis le")
    integrity_code = models.CharField("code d'intégrité", max_length=19)

    class Meta:
        verbose_name = "reçu"
        verbose_name_plural = "reçus"
        ordering = ["-issued_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "number"], name="receipt_school_number_unique"
            )
        ]

    def __str__(self):
        return self.number


class ReceiptCounter(TenantModel):
    """Dernier numéro de reçu attribué, par école et par année civile."""

    year = models.PositiveSmallIntegerField("année")
    last_number = models.PositiveIntegerField("dernier numéro", default=0)

    class Meta:
        verbose_name = "compteur de reçus"
        verbose_name_plural = "compteurs de reçus"
        constraints = [
            models.UniqueConstraint(fields=["school", "year"], name="receiptcounter_unique")
        ]

    def __str__(self):
        return f"{self.year} : {self.last_number}"
