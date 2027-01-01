"""Activités récentes : le journal d'audit de l'école, en phrases lisibles.

Seules les actions de `LABELS` paraissent : une nouvelle action reste donc
invisible tant qu'on ne lui a pas écrit de libellé. Ni l'adresse IP ni
`metadata` ne sont lues.
"""

from __future__ import annotations

from collections.abc import Iterable

from django.db.models import Q

from apps.accounts.models import User
from apps.core.models import AuditLog
from apps.finance.models import Payment
from apps.grades.models import ClassroomSequence
from apps.tenants.models import School

# Jamais de nom d'élève, de parent ou d'enseignant, ni de montant.
LABELS = {
    "submit_grades": "Notes de {classroom} soumises, séquence {number}",
    "validate_grades": "Notes de {classroom} validées, séquence {number}",
    "return_grades": "Notes de {classroom} renvoyées à corriger, séquence {number}",
    "publish_grades": "Notes de {classroom} publiées, séquence {number}",
    "record_payment": "Paiement de pension enregistré, {classroom}",
    "cancel_payment": "Paiement de pension annulé, {classroom}",
    "record_salary": "Salaire d'un enseignant enregistré",
    "cancel_salary": "Versement d'un salaire annulé",
    "decide_teaching_hour": "Cours d'un vacataire validé ou rejeté",
    "correct_teaching_hour": "Cours déjà payé corrigé",
    "cancel_hour_correction": "Correction d'un cours payé retirée",
    "decide_deduction": "Retenue d'un enseignant décidée",
    "create_fee_config": "Pension d'une classe fixée",
    "update_fee_config": "Pension d'une classe modifiée",
    "delete_fee_config": "Pension d'une classe supprimée",
    "copy_fee_config": "Pension copiée vers une autre classe",
    "save_grades": "Notes saisies",
    "create_student": "Élève ajouté",
    "update_student": "Fiche d'un élève modifiée",
    "delete_student": "Élève supprimé",
    "create_teacher": "Enseignant ajouté",
    "update_teacher": "Fiche d'un enseignant modifiée",
    "delete_teacher": "Enseignant supprimé",
    "assign_teacher": "Enseignant affecté à une classe",
    "unassign_teacher": "Enseignant retiré d'une classe",
    "replace_teacher": "Enseignant remplacé dans une classe",
    "create_classroom": "Classe ajoutée",
    "update_classroom": "Classe modifiée",
    "delete_classroom": "Classe supprimée",
    "create_subject": "Matière ajoutée",
    "update_subject": "Matière modifiée",
    "delete_subject": "Matière supprimée",
    "create_academic_year": "Année scolaire ajoutée",
    "activate_academic_year": "Année scolaire activée",
    "archive_academic_year": "Année scolaire archivée",
    "generate_sequences": "Séquences de l'année créées",
    "create_user": "Compte utilisateur créé",
    "update_school_settings": "Réglages de l'école modifiés",
    "create_school_notice": "Mot aux parents écrit",
    "publish_school_notice": "Mot aux parents publié",
    "reject_school_notice": "Mot aux parents refusé",
    "create_support_request": "Demande adressée à un parent ou à l'école",
    "resolve_support_request": "Demande marquée comme réglée",
}


def activity_logs(school: School):
    """Entrées affichables, de la plus récente à la plus ancienne.

    Le super administrateur n'apparaît pas, ni une entrée sans auteur : rien ne
    dit alors qu'elle n'est pas de lui.
    """
    return (
        AuditLog.objects.filter(school=school, action__in=LABELS, user__isnull=False)
        .filter(~Q(user__role=User.Role.SUPER_ADMIN))
        .select_related("user")
        .defer("ip_address", "metadata")
        .order_by("-created_at", "-id")
    )


def _contexts(school: School, logs: list[AuditLog]) -> dict:
    """Classe et séquence de chaque entrée qui les cite, en deux requêtes au plus."""
    ids = {"ClassroomSequence": set(), "Payment": set()}
    for log in logs:
        if log.entity_type in ids:
            ids[log.entity_type].add(log.entity_id)
    contexts = {}
    if ids["ClassroomSequence"]:
        states = ClassroomSequence.objects.for_school(school)
        for pk, name, number in states.filter(pk__in=ids["ClassroomSequence"]).values_list(
            "id", "classroom__name", "sequence__number"
        ):
            contexts[str(pk)] = {"classroom": name, "number": number}
    if ids["Payment"]:
        payments = Payment.objects.for_school(school).filter(pk__in=ids["Payment"])
        for pk, name in payments.values_list("id", "installment__fee_config__classroom__name"):
            contexts[str(pk)] = {"classroom": name}
    return contexts


def describe(school: School, logs: Iterable[AuditLog]) -> list[dict]:
    logs = list(logs)
    contexts = _contexts(school, logs)
    missing = {"classroom": "classe inconnue", "number": "?"}
    return [
        {
            "id": log.id,
            "label": LABELS[log.action].format_map(missing | contexts.get(log.entity_id, {})),
            "actor_name": log.user.get_full_name() or log.user.get_role_display(),
            "created_at": log.created_at,
        }
        for log in logs
    ]


def recent_activities(school: School, limit: int) -> list[dict]:
    return describe(school, activity_logs(school)[:limit])
