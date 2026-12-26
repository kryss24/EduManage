"""Journal d'activité de démonstration, d'après les notes et les paiements créés."""

from apps.core.models import AuditLog
from apps.finance.models import Payment
from apps.grades.models import GradeWorkflowEvent

from .context import DemoContext

_WORKFLOW_ACTIONS = {
    "SUBMITTED": "submit_grades",
    "VALIDATED": "validate_grades",
    "RETURNED": "return_grades",
    "PUBLISHED": "publish_grades",
}
_MAX_PAYMENTS = 20


def _entries(ctx: DemoContext):
    """`(date, auteur, action, type, identifiant)` de chaque activité."""
    for event in GradeWorkflowEvent.objects.for_school(ctx.school):
        action = _WORKFLOW_ACTIONS[event.action]
        state_id = event.classroom_sequence_id
        yield event.occurred_at, event.actor_id, action, "ClassroomSequence", state_id
    payments = Payment.objects.for_school(ctx.school).order_by("-paid_at")
    for payment in payments[:_MAX_PAYMENTS]:
        yield payment.paid_at, payment.cashier_id, "record_payment", "Payment", payment.id
    for payment in payments.filter(cancelled_at__isnull=False):
        yield payment.cancelled_at, payment.cancelled_by_id, "cancel_payment", "Payment", payment.id


def seed_activities(ctx: DemoContext):
    if AuditLog.objects.filter(school=ctx.school, action__in=["record_payment"]).exists():
        return
    for moment, user_id, action, entity_type, entity_id in _entries(ctx):
        entry = AuditLog.objects.create(
            school=ctx.school,
            user_id=user_id,
            action=action,
            entity_type=entity_type,
            entity_id=str(entity_id),
        )
        # `created_at` prend toujours l'heure courante à la création.
        AuditLog.objects.filter(pk=entry.pk).update(created_at=moment)
        ctx.summary["audit_logs"] += 1
