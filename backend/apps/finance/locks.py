"""Protection des tranches qui ont des paiements."""

from django.db.models import Sum

from .models import FeeConfig, FeeInstallment, Payment


def paid_amount(installment: FeeInstallment) -> int:
    """Plus gros total payé sur la tranche par un même élève.

    C'est lui, et non le total de la classe, sous lequel le montant de la
    tranche ne peut pas descendre.
    """
    totals = (
        Payment.objects.filter(installment=installment, status=Payment.Status.VALID)
        .order_by()
        .values("student")
        .annotate(total=Sum("amount"))
    )
    return max((row["total"] for row in totals), default=0)


def is_installment_locked(installment: FeeInstallment) -> bool:
    """Même annulé, un paiement garde sa tranche : il n'est jamais effacé."""
    return installment.payments.exists()


def is_config_locked(config: FeeConfig) -> bool:
    return Payment.objects.filter(installment__fee_config=config).exists()
