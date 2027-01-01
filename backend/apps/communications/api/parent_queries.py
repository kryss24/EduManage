"""Résultats et pension d'un enfant, pour l'espace parent.

Chaque fonction reçoit un `Child` déjà vérifié par `apps.communications.children`.
Les résultats viennent uniquement des bulletins figés à la publication : une
séquence non publiée n'a pas de bulletin, elle est donc absente.
"""

from __future__ import annotations

from django.db.models import Q, Sum

from apps.academics.api.services.context import school_today
from apps.academics.models import Enrollment
from apps.communications.children import Child, visible_enrollments
from apps.finance.api.payment_queries import Account, school_payments, student_accounts
from apps.finance.dues import UNCONFIGURED
from apps.finance.models import FeeConfig, Payment
from apps.grades.calculations import annual_average
from apps.grades.models import ReportCard
from apps.rollover.models import Outcome, PupilDecision
from apps.rollover.pupils import SEQUENCES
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


def child_years(child: Child) -> list[dict]:
    """Ses années et le reste à payer de chacune, en trois requêtes."""
    enrollments = list(visible_enrollments([child.student.pk]))
    rooms = [enrollment.classroom_id for enrollment in enrollments]
    due = dict(
        FeeConfig.objects.filter(classroom__in=rooms).values_list("classroom", "total_amount")
    )
    payments = Payment.objects.filter(student=child.student, status=Payment.Status.VALID)
    by_year = payments.order_by().values_list("installment__fee_config__academic_year")
    paid = dict(by_year.annotate(Sum("amount")))
    rows = [
        {
            "academic_year": item.academic_year,
            "classroom": item.classroom,
            "remaining_amount": (
                0
                if item.academic_year.hides_debts
                else max(due.get(item.classroom_id, 0) - paid.get(item.academic_year_id, 0), 0)
            ),
        }
        for item in enrollments
    ]
    return sorted(rows, key=lambda row: row["academic_year"].start_date, reverse=True)


def child_annual(child: Child, averages: list) -> dict | None:
    """Moyenne de l'année et décision, connues quand tout est publié.

    La décision se lit une fois l'année suivante activée.
    """
    if len(averages) < SEQUENCES:
        return None
    decision = (
        PupilDecision.objects.filter(student=child.student, plan__source_year=child.year)
        .exclude(outcome=Outcome.UNDECIDED)
        .filter(Q(plan__year__is_active=True) | Q(plan__year__is_archived=True))
        .select_related("plan")
        .first()
    )
    following = None
    if decision is not None:
        following = Enrollment.objects.filter(
            student=child.student, academic_year=decision.plan.year
        ).select_related("classroom")
        following = following.first()
    return {
        "average": annual_average(averages),
        "outcome": decision and decision.outcome,
        "next_classroom_name": following.classroom.name if following else "",
    }


def _account(school: School, child: Child) -> Account | None:
    accounts = student_accounts(school, child.year, student_id=child.student.id)
    return accounts[0] if accounts else None


def _is_waived(child: Child) -> bool:
    return bool(child.year and child.year.hides_debts)


def _tuition(account: Account | None, waived: bool = False) -> dict:
    """`waived` : l'école ne réclame plus le reste, le parent ne le voit donc pas."""
    installments = account.installments if account and not waived else []
    unpaid = [item for item in installments if item["remaining_amount"] > 0]
    return {
        "overall_status": account.overall_status if account else UNCONFIGURED,
        "total_due": account.total_due if account else 0,
        "total_paid": account.total_paid if account else 0,
        "total_remaining": account.total_remaining if account and not waived else 0,
        "next_installment": min(unpaid, key=lambda item: item["due_date"], default=None),
    }


def child_overview(school: School, child: Child, sequence_id=None) -> dict:
    results = child_results(school, child, sequence_id)
    return {
        **results,
        "recent_grades": results["subjects"][:RECENT_GRADES],
        "tuition_summary": _tuition(_account(school, child), _is_waived(child)),
    }


def child_tuition(school: School, child: Child) -> dict:
    """Tranches de l'année et paiements de l'enfant, annulés compris."""
    account = _account(school, child)
    waived = _is_waived(child)
    payments = school_payments(school).filter(
        student=child.student, installment__fee_config__academic_year=child.year
    )
    return {
        "child": child,
        "years": child_years(child),
        "is_waived": waived,
        "reference_date": school_today(school),
        **_tuition(account, waived),
        "installments": account.installments if account and not waived else [],
        "payments": payments.order_by("-paid_at", "id"),
    }
