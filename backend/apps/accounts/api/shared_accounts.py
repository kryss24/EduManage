"""Comptes partagés entre écoles : accès de chacune, demande et réponse du titulaire.

Aucune école n'apprend qu'un compte existe ailleurs : elle reçoit la même
réponse, la même trace d'audit et la même ligne que pour un compte neuf.
"""

from __future__ import annotations

from django.conf import settings
from django.db import transaction
from rest_framework.exceptions import NotFound

from apps.accounts.models import SHARED_ROLES, SchoolAccess, User
from apps.accounts.school_access import forget_linked_schools, pending_accesses
from apps.accounts.token_utils import revoke_refresh_tokens
from apps.core.audit import record_audit
from apps.core.background import run_in_background
from apps.core.notifications import Message, Notifier
from apps.core.rls import AdminReason, admin_context
from apps.tenants.models import School

Status = SchoolAccess.Status


def accesses_of(user: User, school: School, role: str | None = None) -> list[SchoolAccess]:
    """Accès de ce compte à cette école, un par rôle ; aucun s'il n'est pas partageable."""
    if user.role not in SHARED_ROLES:
        return []
    accesses = SchoolAccess.objects.select_for_update().filter(user=user, school=school)
    return list(accesses.filter(role=role) if role else accesses)


def _keep_account_in_step(user: User) -> None:
    """Le compte reste ouvert tant qu'une école, au moins, lui laisse un accès."""
    is_active = SchoolAccess.objects.filter(user=user, is_active=True).exists()
    # Sans condition sur l'état lu plus tôt : une autre école a pu le changer.
    User.objects.filter(pk=user.pk).update(is_active=is_active)
    user.is_active = is_active
    if not is_active:
        revoke_refresh_tokens(User.objects.filter(pk=user.pk))


def _lock_account(user: User) -> None:
    """Deux écoles qui agissent en même temps passent l'une après l'autre."""
    User.objects.select_for_update(no_key=True, of=("self",)).get(pk=user.pk)


@transaction.atomic
def set_accesses_active(user: User, accesses: list[SchoolAccess], is_active: bool) -> None:
    """Coupe ou rend les accès donnés par une seule école ; les autres ne changent pas."""
    with admin_context(AdminReason.SCHOOL_ACCESS):
        _lock_account(user)
        for access in accesses:
            access.is_active = is_active
            access.save(update_fields=["is_active", "updated_at"])
        _keep_account_in_step(user)


@admin_context(AdminReason.SCHOOL_ACCESS)
def is_shared(user: User) -> bool:
    """Compte relié à plus d'une école, ou dans deux rôles. Ne jamais le dire à une école."""
    return user.role in SHARED_ROLES and user.school_accesses.count() > 1


def request_access(user: User, school: School, role: str, typed: dict, request) -> None:
    """Demande au titulaire d'un compte existant s'il accepte cette école dans ce rôle.

    Sans effet s'il l'y a déjà. `typed` : le nom et le téléphone saisis par l'école,
    les seuls qu'elle verra.
    """
    with admin_context(AdminReason.SCHOOL_ACCESS):
        _lock_account(user)
        access, created = SchoolAccess.objects.get_or_create(
            user=user, school=school, role=role, defaults={"status": Status.PENDING, **typed}
        )
        _keep_account_in_step(user)
    if not created:
        return
    # La même trace qu'un compte neuf : le journal ne doit pas faire la différence.
    record_audit(
        request,
        action="create_user",
        entity_type="User",
        entity_id=user.id,
        metadata={"role": role},
        school=school,
    )
    transaction.on_commit(lambda: queue_access_request(access))


def queue_access_request(access: SchoolAccess) -> None:
    run_in_background(send_access_request, access.pk)


REQUEST_SUBJECTS = {
    User.Role.PARENT: "Une école souhaite vous relier à ses élèves",
    User.Role.TEACHER: "Une école souhaite vous compter parmi ses enseignants",
}


def send_access_request(access_id) -> None:
    with admin_context(AdminReason.SCHOOL_ACCESS):
        access = SchoolAccess.objects.select_related("user", "school").get(pk=access_id)
    Notifier().send(
        access.user,
        Message(
            subject=REQUEST_SUBJECTS[access.role],
            template="accounts/email/school_request",
            context={
                "user": access.user,
                "school": access.school,
                "is_teacher": access.role == User.Role.TEACHER,
                "url": f"{settings.FRONTEND_BASE_URL}/login",
            },
        ),
    )


def _pending(user: User, role: str, access_id) -> SchoolAccess:
    access = (
        pending_accesses(user, role)
        .select_for_update(of=("self",))
        .select_related("school")
        .filter(pk=access_id)
        .first()
    )
    if access is None:
        raise NotFound("Demande introuvable.")
    return access


def _audit_answer(request, action: str, access: SchoolAccess) -> None:
    record_audit(
        request,
        action=action,
        entity_type="SchoolAccess",
        entity_id=access.pk,
        school=access.school,
    )


@transaction.atomic
@admin_context(AdminReason.SCHOOL_ACCESS)
def accept_school(user: User, role: str, access_id, request) -> None:
    access = _pending(user, role, access_id)
    access.status = Status.ACCEPTED
    access.save(update_fields=["status", "updated_at"])
    forget_linked_schools(user)
    _audit_answer(request, "accept_school_access", access)


@transaction.atomic
@admin_context(AdminReason.SCHOOL_ACCESS)
def refuse_school(user: User, role: str, access_id, request) -> None:
    """La fiche de l'école reste, sans compte."""
    _lock_account(user)
    access = _pending(user, role, access_id)
    records = user.teacher_profiles if role == User.Role.TEACHER else user.guardian_profiles
    records.filter(school=access.school).update(user=None)
    _audit_answer(request, "refuse_school_access", access)
    access.delete()
    _keep_account_in_step(user)
