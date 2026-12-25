"""Recouvrement d'un groupe d'élèves : un seul calcul pour la synthèse et les rapports."""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass

from .dues import collection_rate


@dataclass(frozen=True)
class Recovery:
    """Un élève parti ne doit plus rien, mais ce qu'il a versé reste compté : le
    total attendu est toujours la somme de l'encaissé et du restant."""

    students_count: int
    collected: int
    remaining: int
    overdue_amount: int
    overdue_students_count: int

    @property
    def expected(self) -> int:
        return self.collected + self.remaining

    @property
    def rate(self) -> float:
        return collection_rate(self.collected, self.expected)


def compute_recovery(accounts: Iterable) -> Recovery:
    """`accounts` : résultat de `payment_queries.student_accounts`."""
    accounts = list(accounts)
    active = [account for account in accounts if account.student.is_active]
    overdue = [account.overdue_amount for account in active if account.overdue_amount]
    return Recovery(
        students_count=len(active),
        collected=sum(account.total_paid for account in accounts),
        remaining=sum(account.total_remaining for account in active),
        overdue_amount=sum(overdue),
        overdue_students_count=len(overdue),
    )
