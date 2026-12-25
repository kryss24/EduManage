"""Ce qu'un élève doit et a payé : fonctions pures, en entiers."""

from __future__ import annotations

import datetime

PAID = "PAID"
PARTIAL = "PARTIAL"
OVERDUE = "OVERDUE"
PENDING = "PENDING"
UNCONFIGURED = "UNCONFIGURED"
TUITION_STATUSES = [PAID, PARTIAL, OVERDUE, PENDING, UNCONFIGURED]


def installment_status(
    amount: int, paid: int, due_date: datetime.date, today: datetime.date, grace_days: int = 0
) -> str:
    """En retard dès le lendemain de l'échéance, délai de grâce compris."""
    if paid >= amount:
        return PAID
    if due_date + datetime.timedelta(days=grace_days) < today:
        return OVERDUE
    return PARTIAL if paid else PENDING


def overall_status(statuses: list[str], total_paid: int) -> str:
    """Statut de l'élève, d'après celui de ses tranches."""
    if not statuses:
        return UNCONFIGURED
    if all(status == PAID for status in statuses):
        return PAID
    if OVERDUE in statuses:
        return OVERDUE
    return PARTIAL if total_paid else PENDING


def collection_rate(collected: int, expected: int) -> float:
    """Pourcentage encaissé, à une décimale, calculé en entiers (FIN-03).

    Jamais 100 % tant qu'il reste un franc à encaisser.
    """
    if expected <= 0:
        return 0.0
    tenths = (2000 * collected + expected) // (2 * expected)
    if collected < expected:
        tenths = min(tenths, 999)
    return tenths / 10
