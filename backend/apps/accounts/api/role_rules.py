"""Qui peut donner, changer ou couper un rôle dans une école."""

from __future__ import annotations

from apps.accounts.models import SchoolAccess, User
from apps.core.exceptions import BusinessError
from apps.tenants.models import School
from apps.tenants.plans import ensure_feature

from .shared_accounts import is_shared

Role = User.Role

# Rôles qu'un acteur peut attribuer et gérer. SUPER_ADMIN n'y figure jamais.
MANAGEABLE_ROLES = {
    Role.SCHOOL_ADMIN: {Role.TEACHER, Role.PARENT, Role.CASHIER},
    Role.SUPER_ADMIN: {Role.SCHOOL_ADMIN, Role.TEACHER, Role.PARENT, Role.CASHIER},
}


def check_can_manage_role(actor: User, role: str) -> None:
    if role not in MANAGEABLE_ROLES.get(actor.role, set()):
        raise BusinessError(
            "Vous ne pouvez pas gérer un compte ayant ce rôle.",
            code="role_not_allowed",
            status_code=403,
        )


def check_can_manage(actor: User, target: User, accesses: list[SchoolAccess]) -> None:
    """`accesses` : ceux que donne l'école. Un rôle donné ailleurs ne la regarde pas."""
    if actor.pk != target.pk:
        for access in accesses:
            check_can_manage_role(actor, access.role)


def check_role_change(actor: User, user: User, school: School, new_role: str) -> None:
    if actor.pk == user.pk:
        raise BusinessError(
            "Vous ne pouvez pas modifier votre propre rôle.", code="cannot_change_own_role"
        )
    check_can_manage_role(actor, new_role)
    # `is_shared` : même refus, pour ne pas dire que le compte sert aussi ailleurs.
    if user.teacher_profiles.exists() or user.guardian_profiles.exists() or is_shared(user):
        raise BusinessError(
            "Ce compte est lié à une fiche ou à plusieurs rôles : son rôle ne peut pas changer.",
            code="role_linked_to_profile",
        )
    if new_role == Role.PARENT:
        ensure_feature(school, "parent_space")


def check_not_last_admin(school: School, accesses: list[SchoolAccess]) -> None:
    """À appeler école verrouillée : deux retraits simultanés passent l'un après l'autre."""
    admins = SchoolAccess.objects.filter(
        school=school,
        role=Role.SCHOOL_ADMIN,
        status=SchoolAccess.Status.ACCEPTED,
        is_active=True,
        user__is_active=True,
    )
    lost = [access.pk for access in accesses]
    if admins.filter(pk__in=lost).exists() and not admins.exclude(pk__in=lost).exists():
        raise BusinessError(
            "Cette école doit garder au moins un administrateur actif.",
            code="last_school_admin",
        )
