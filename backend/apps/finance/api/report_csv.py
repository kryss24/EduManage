"""Colonnes des exports CSV."""

from __future__ import annotations

from collections.abc import Iterable, Iterator

from django.utils.dateparse import parse_datetime

from apps.academics.api.services.context import school_zone
from apps.finance.models import Payment
from apps.tenants.models import PaymentMethod, School

from .ledger import EXPENSE, INCOME
from .report_queries import UnpaidRow
from .report_serializers import UnpaidRowSerializer

STATUS_LABELS = {
    "PAID": "Soldé",
    "PARTIAL": "Partiel",
    "OVERDUE": "En retard",
    "PENDING": "À échoir",
    "UNCONFIGURED": "Sans pension",
}
UNPAID_HEADER = [
    "Matricule",
    "Élève",
    "Classe",
    "Téléphone tuteur",
    "Total dû (FCFA)",
    "Total payé (FCFA)",
    "Reste à payer (FCFA)",
    "Montant en retard (FCFA)",
    "Plus ancienne échéance",
    "Jours de retard",
    "Statut",
]
LEDGER_HEADER = [
    "Date",
    "Numéro",
    "Type",
    "Tiers",
    "Matricule",
    "Classe",
    "Libellé",
    "Mode de paiement",
    "Entrée (FCFA)",
    "Sortie (FCFA)",
    "Montant annulé (FCFA)",
    "Statut",
    "Enregistré par",
    "Motif d'annulation",
    "Note",
]


def unpaid_lines(rows: Iterable[UnpaidRow]) -> Iterator[list]:
    for row in rows:
        shown = UnpaidRowSerializer(row).data
        yield [
            shown["matricule"],
            shown["student_name"],
            shown["classroom_name"],
            shown["guardian_phone"] or "",
            shown["total_due"],
            shown["total_paid"],
            shown["total_remaining"],
            shown["overdue_amount"],
            shown["oldest_due_date"],
            shown["days_overdue"],
            STATUS_LABELS[shown["overall_status"]],
        ]


def ledger_lines(school: School, entries: Iterable[dict]) -> Iterator[list]:
    """Un montant annulé a sa propre colonne : additionner les entrées et les
    sorties donne toujours le vrai mouvement de caisse."""
    zone = school_zone(school)
    methods, statuses = dict(PaymentMethod.choices), dict(Payment.Status.choices)
    for entry in entries:
        valid, kind = entry["status"] == Payment.Status.VALID, entry["entry_type"]
        amount = entry["amount"]
        yield [
            f"{parse_datetime(entry['paid_at']).astimezone(zone):%d/%m/%Y %H:%M}",
            entry["receipt_number"],
            "Sortie" if kind == EXPENSE else "Entrée",
            entry["student_name"],
            entry["student_matricule"] if kind == INCOME else "",
            entry["classroom_name"] if kind == INCOME else "",
            entry["installment_label"],
            methods[entry["payment_method"]],
            amount if valid and kind == INCOME else "",
            amount if valid and kind == EXPENSE else "",
            "" if valid else amount,
            statuses[entry["status"]],
            entry["recorded_by_name"],
            entry["cancellation_reason"] or "",
            entry["note"],
        ]
