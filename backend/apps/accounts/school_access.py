"""Écoles d'un compte : la seule réponse à « où ce compte a-t-il accès ? ».

Un parent ou un enseignant a un seul compte pour toutes ses écoles. Les autres
rôles n'ont que celle de leur compte. Une école désactivée ne compte pas.
"""

from __future__ import annotations

from apps.accounts.models import SHARED_ROLES, SchoolAccess, User
from apps.core.rls import AdminReason, admin_context
from apps.tenants.models import School

Status = SchoolAccess.Status


def linked_schools(user: User) -> list[School]:
    """Écoles actives où ce compte a accès, la plus ancienne d'abord.

    Lues une fois par requête, puis gardées sur l'utilisateur.
    """
    if user.role not in SHARED_ROLES:
        return [user.school] if user.school_id and user.school.is_active else []
    if not hasattr(user, "_linked_schools"):
        with admin_context(AdminReason.AUTHENTICATION):
            accesses = SchoolAccess.objects.filter(
                user=user, status=Status.ACCEPTED, is_active=True, school__is_active=True
            ).select_related("school")
            user._linked_schools = [access.school for access in accesses]
    return user._linked_schools


def forget_linked_schools(user: User) -> None:
    """À appeler après un changement d'accès dans la même requête."""
    user.__dict__.pop("_linked_schools", None)


def current_school(user: User) -> School | None:
    """École par défaut du compte, quand la requête n'en désigne aucune."""
    if user.role not in SHARED_ROLES:
        return user.school
    return next(iter(linked_schools(user)), None)


def pending_accesses(user: User):
    """Écoles qui attendent l'accord du titulaire. À lire en contexte administratif."""
    return SchoolAccess.objects.filter(
        user=user, status=Status.PENDING, is_active=True, school__is_active=True
    )


def can_sign_in(user: User) -> bool:
    """Un compte sans école peut se connecter pour répondre à une demande."""
    if not user.is_active:
        return False
    if user.role == User.Role.SUPER_ADMIN or linked_schools(user):
        return True
    if user.role not in SHARED_ROLES:
        return False
    with admin_context(AdminReason.AUTHENTICATION):
        return pending_accesses(user).exists()


def has_access(user: User, school_id) -> bool:
    """Compte relié à cette école, actif ou non : sert aux règles de cohérence."""
    if user.role not in SHARED_ROLES:
        return user.school_id == school_id
    return user.school_accesses.filter(school=school_id, status=Status.ACCEPTED).exists()


def active_accounts(school: School):
    """Comptes partagés qui ont accepté cette école et y ont encore accès."""
    accesses = SchoolAccess.objects.filter(school=school, status=Status.ACCEPTED, is_active=True)
    return accesses.values("user")
