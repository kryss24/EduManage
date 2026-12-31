"""Création des notifications affichées dans l'application.

Aucune donnée sensible dans les textes : ni note, ni montant, ni contenu d'un
message. Ils invitent à ouvrir la page, qui refait tous les contrôles d'accès.
À ne pas confondre avec `apps.core.notifications`, qui envoie les e-mails.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import timedelta

from django.utils import timezone

from apps.attendance.models import Justification
from apps.core.rls import AdminReason, admin_context
from apps.finance.models import Payment
from apps.grades.models import ClassroomSequence, ReportCard
from apps.tenants.models import School
from apps.tenants.plans import limits_for

from .attendance_texts import day_label
from .audience import Audience, parents_by_student
from .models import Notification, SchoolNotice, SupportMessage, SupportRequest

RETENTION_DAYS = 180
Category = Notification.Category


def _create(school: School, event: str, rows: list[dict]) -> None:
    """Une ligne par destinataire ; un évènement déjà notifié est ignoré."""
    if not limits_for(school).parent_messages:
        return
    # Sans `full_clean()` : tout est construit ici, à partir de l'école.
    Notification.objects.bulk_create(
        [Notification(school=school, event=event, **row) for row in rows],
        ignore_conflicts=True,
        batch_size=500,
    )


def _child_link(page: str, student_id) -> str:
    return f"{page}?child={student_id}"


def notify_grades_published(state: ClassroomSequence) -> None:
    """Une notification par parent, même s'il a plusieurs enfants dans la classe."""
    cards = ReportCard.objects.filter(classroom=state.classroom_id, sequence=state.sequence_id)
    names = dict(
        cards.order_by("student__first_name").values_list("student_id", "student__first_name")
    )
    parents = parents_by_student(state.school, names)
    children = defaultdict(list)
    for student_id in names:
        for user_id in parents.get(student_id, ()):
            children[user_id].append(student_id)
    rows = [
        {
            "user_id": user_id,
            "category": Category.GRADES,
            "title": "Résultats publiés",
            "message": (
                f"Les résultats de {' et '.join(names[item] for item in student_ids)} "
                f"pour la séquence {state.sequence.number} sont disponibles."
            ),
            "link": _child_link("/parent/results", student_ids[0]),
            "student_id": student_ids[0] if len(student_ids) == 1 else None,
        }
        for user_id, student_ids in children.items()
    ]
    _create(state.school, f"grades:{state.id}", rows)


def notify_payment_recorded(payment: Payment) -> None:
    student = payment.student
    rows = [
        {
            "user_id": user_id,
            "category": Category.PAYMENT,
            "title": "Paiement enregistré",
            "message": (
                f"Un paiement pour {student.first_name} a été enregistré. Le reçu est disponible."
            ),
            "link": _child_link("/parent", student.id),
            "student_id": student.id,
        }
        for user_id in parents_by_student(payment.school, [student.id])[student.id]
    ]
    _create(payment.school, f"payment:{payment.id}", rows)


def notify_payment_cancelled(payment: Payment) -> None:
    student = payment.student
    rows = [
        {
            "user_id": user_id,
            "category": Category.PAYMENT,
            "title": "Paiement annulé",
            "message": (
                f"Un paiement pour {student.first_name} a été annulé par l'école. "
                "Le reste à payer a été mis à jour."
            ),
            "link": _child_link("/parent", student.id),
            "student_id": student.id,
        }
        for user_id in parents_by_student(payment.school, [student.id])[student.id]
    ]
    _create(payment.school, f"payment-cancelled:{payment.id}", rows)


def _notify_support(support: SupportRequest, event: str, title: str, message: str) -> None:
    row = {
        "user_id": support.parent_id,
        "category": Category.GENERAL,
        "title": title,
        "message": message,
        "link": f"/parent/support?request={support.id}",
        "student_id": support.student_id,
    }
    _create(support.school, event, [row])


def notify_support_answered(message: SupportMessage) -> None:
    _notify_support(
        message.request,
        f"support:{message.id}",
        "Réponse de l'école",
        "L'école a répondu à votre demande.",
    )


def notify_support_resolved_by_school(support: SupportRequest) -> None:
    """L'accord du parent est encore attendu ; un nouvel accord notifie de nouveau."""
    moment = int(support.school_satisfied_at.timestamp())
    _notify_support(
        support,
        f"support-resolved:{support.id}:{moment}",
        "Votre demande est-elle réglée ?",
        "Pour l'école, votre demande est réglée. Dites-nous si c'est aussi le cas pour vous.",
    )


def notify_justification_decided(justification: Justification) -> None:
    """Sans le motif ni la réponse : ils peuvent parler de la santé de l'enfant."""
    student = justification.student
    moment = int(justification.decided_at.timestamp())
    accepted = justification.status == Justification.Status.ACCEPTED
    title = "L'absence de {} est justifiée" if accepted else "Motif d'absence de {} refusé"
    answer = (
        "L'école a accepté votre motif." if accepted else "L'école n'a pas accepté votre motif."
    )
    first, last = day_label(justification.start_date), day_label(justification.end_date)
    days = first if first == last else f"Du {first} au {last}"
    row = {
        "user_id": justification.created_by_id,
        "category": Category.ATTENDANCE,
        "title": title.format(student.first_name)[:120],
        "message": f"{days[0].upper()}{days[1:]}. {answer}",
        "link": _child_link("/parent/attendance", student.id),
        "student_id": student.id,
    }
    _create(justification.school, f"justification:{justification.id}:{moment}", [row])


def _notice_event(notice: SchoolNotice) -> str:
    return f"notice:{notice.id}"


def notify_notice_published(notice: SchoolNotice) -> None:
    """Peut être rappelée si les destinataires changent : seuls les nouveaux sont notifiés."""
    rows = [
        {
            "user_id": user_id,
            "category": Category.GENERAL,
            "title": "Nouveau mot de l'école",
            "message": "L'école vous a adressé un mot.",
            "link": "/parent",
            "student_id": notice.student_id,
        }
        for user_id in Audience(notice.school).of(notice)
    ]
    _create(notice.school, _notice_event(notice), rows)


def forget_notice(notice: SchoolNotice, keep=()) -> None:
    """Retire la notification de ceux à qui le mot n'est plus adressé."""
    sent = Notification.objects.for_school(notice.school_id).filter(event=_notice_event(notice))
    sent.exclude(user__in=keep).delete()


@admin_context(AdminReason.MAINTENANCE)
def delete_old_notifications(days: int = RETENTION_DAYS) -> int:
    limit = timezone.now() - timedelta(days=days)
    return Notification.objects.filter(created_at__lt=limit).delete()[0]
