"""Protection des tranches déjà payées.

Seul point à brancher quand les paiements existeront (B4a) : `paid_amount`
lira alors les paiements valides de la tranche. Toutes les règles
de modification, de copie et de suppression en dépendent déjà.
"""

from .models import FeeConfig, FeeInstallment


def paid_amount(installment: FeeInstallment) -> int:
    """Plus gros total payé sur la tranche par un même élève.

    C'est lui, et non le total de la classe, sous lequel le montant de la
    tranche ne peut pas descendre.
    """
    return 0


def is_installment_locked(installment: FeeInstallment) -> bool:
    return paid_amount(installment) > 0


def is_config_locked(config: FeeConfig) -> bool:
    return any(is_installment_locked(item) for item in config.installments.all())
