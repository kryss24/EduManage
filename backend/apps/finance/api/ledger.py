"""Historique des mouvements : paiements de pension (entrées) et salaires (sorties)."""

from __future__ import annotations

from collections.abc import Iterable, Iterator
from itertools import batched

from django.db.models import Value
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters

from apps.accounts.features import AccessLevel, access_level_for, level_satisfies
from apps.core.filters import StrictOrderingFilter
from apps.finance.models import SalaryPayment
from apps.tenants.models import School

from .filters import PaymentFilter, SalaryEntryFilter
from .payment_queries import payments_visible_to, school_payments
from .payment_serializers import PaymentSerializer
from .salary_queries import salary_payments
from .salary_serializers import salary_entry

INCOME, EXPENSE = "INCOME", "EXPENSE"
_CHUNK = 200


def _keys(queryset, entry_type: str):
    """De quoi trier et paginer les deux tables ensemble."""
    rows = queryset.order_by().annotate(entry=Value(entry_type))
    return rows.values_list("id", "paid_at", "amount", "entry")


def load_entries(school: School, rows: Iterable[tuple]) -> list[dict]:
    """Lignes complètes, dans l'ordre reçu, en deux requêtes au plus."""
    rows = list(rows)
    income = [row[0] for row in rows if row[3] == INCOME]
    expenses = [row[0] for row in rows if row[3] == EXPENSE]
    entries = {}
    if income:
        serializer = PaymentSerializer()  # un seul pour toutes les lignes : bien plus léger
        for payment in school_payments(school).filter(pk__in=income):
            entries[payment.pk] = serializer.to_representation(payment)
    if expenses:
        for salary in salary_payments(school).filter(pk__in=expenses):
            entries[salary.pk] = salary_entry(salary)
    return [entries[row[0]] for row in rows]


def iter_entries(school: School, ledger) -> Iterator[dict]:
    """Tout l'historique, par paquets : jamais entièrement en mémoire."""
    for rows in batched(ledger.iterator(chunk_size=_CHUNK), _CHUNK):
        yield from load_entries(school, rows)


class LedgerMixin:
    """Filtres et tri de l'historique, pour la liste et pour l'export."""

    filter_backends = [DjangoFilterBackend, filters.SearchFilter, StrictOrderingFilter]
    filterset_class = PaymentFilter
    search_fields = [
        "student__last_name",
        "student__first_name",
        "student__matricule",
        "receipt__number",
        "installment__label",
        "note",
    ]
    ordering_fields = ["paid_at", "amount"]
    ordering = ["-paid_at"]

    def sees_salaries(self) -> bool:
        granted = access_level_for(self.request.user.role, "teacher_salaries")
        return level_satisfies(granted, AccessLevel.READ)

    def get_ledger(self):
        school = self.get_scoped_school()
        payments = payments_visible_to(self.request.user, school)
        for backend in self.filter_backends:
            payments = backend().filter_queryset(self.request, payments, self)
        ordering = payments.query.order_by
        rows = _keys(payments, INCOME)
        if self.sees_salaries():
            salaries = SalaryPayment.objects.for_school(school)
            params = self.request.query_params
            salaries = SalaryEntryFilter(params, salaries, request=self.request).qs
            rows = rows.union(_keys(salaries, EXPENSE), all=True)
        return rows.order_by(*ordering, "id")
