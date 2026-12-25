"""Résultats et pension d'un enfant, pour l'espace parent.

Chaque fonction reçoit un `Child` déjà vérifié par `apps.communications.children`.
Les résultats viennent uniquement des bulletins figés à la publication : une
séquence non publiée n'a pas de bulletin, elle est donc absente.
"""

from __future__ import annotations

from apps.academics.api.services.context import school_today
from apps.communications.children import Child
from apps.finance.api.payment_queries import Account, school_payments, student_accounts
from apps.finance.dues import UNCONFIGURED
from apps.grades.models import ReportCard
from apps.tenants.models import School
from apps.tenants.school_settings import get_school_settings

RECENT_GRADES = 5


def _published_cards(child: Child) -> list[ReportCard]:
    cards = ReportCard.objects.filter(student=child.student, sequence__academic_year=child.year)
    return list(cards.select_related("sequence").order_by("sequence__number"))


def _sequence(card: ReportCard) -> dict:
    return {
        "id": card.sequence_id,
        "number": card.sequence.number,
        "trimester": card.sequence.trimester,
        "is_published": True,
    }


def _select(cards: list[ReportCard], sequence_id) -> ReportCard | None:
    """Séquence demandée, sinon la dernière publiée.

    Une séquence non publiée est traitée comme une séquence inconnue : la
    réponse ne dit pas laquelle des deux c'est.
    """
    latest = cards[-1] if cards else None
    return next((card for card in cards if card.sequence_id == sequence_id), latest)


def _subjects(card: ReportCard, show_average: bool) -> list[dict]:
    return [
        {
            "subject_id": line.subject_id,
            "subject_name": line.subject_name,
            "coefficient": line.coefficient,
            "teacher_name": line.teacher_name,
            "value": line.value,
            "class_average": line.class_average if show_average else None,
            "appreciation": line.appreciation or None,
        }
        for line in card.lines.order_by("subject_name", "id")
    ]


def child_results(school: School, child: Child, sequence_id=None) -> dict:
    cards = _published_cards(child)
    card = _select(cards, sequence_id)
    settings = get_school_settings(school)
    return {
        "child": child,
        "sequences": [_sequence(item) for item in cards],
        "selected_sequence": card and _sequence(card),
        "is_published": card is not None,
        "overall_average": card and card.average,
        "rank": card.rank if card and settings.parents_see_rank else None,
        "class_average": (
            card.class_average if card and settings.parents_see_class_average else None
        ),
        "class_size": card.class_size if card else 0,
        "appreciation": card and card.appreciation,
        "subjects": _subjects(card, settings.parents_see_class_average) if card else [],
        "evolution": [
            {
                "sequence_id": item.sequence_id,
                "sequence_number": item.sequence.number,
                "label": f"Séq. {item.sequence.number}",
                "average": item.average,
            }
            for item in cards
        ],
    }


def _account(school: School, child: Child) -> Account | None:
    accounts = student_accounts(school, child.year, student_id=child.student.id)
    return accounts[0] if accounts else None


def _tuition(account: Account | None) -> dict:
    installments = account.installments if account else []
    unpaid = [item for item in installments if item["remaining_amount"] > 0]
    return {
        "overall_status": account.overall_status if account else UNCONFIGURED,
        "total_due": account.total_due if account else 0,
        "total_paid": account.total_paid if account else 0,
        "total_remaining": account.total_remaining if account else 0,
        "next_installment": min(unpaid, key=lambda item: item["due_date"], default=None),
    }


def child_overview(school: School, child: Child, sequence_id=None) -> dict:
    results = child_results(school, child, sequence_id)
    return {
        **results,
        "recent_grades": results["subjects"][:RECENT_GRADES],
        "tuition_summary": _tuition(_account(school, child)),
    }


def child_tuition(school: School, child: Child) -> dict:
    """Tranches de l'année et paiements de l'enfant, annulés compris."""
    account = _account(school, child)
    payments = school_payments(school).filter(
        student=child.student, installment__fee_config__academic_year=child.year
    )
    return {
        "child": child,
        "reference_date": school_today(school),
        **_tuition(account),
        "installments": account.installments if account else [],
        "payments": payments.order_by("-paid_at", "id"),
    }
