"""Écoles et rôles d'un compte : la seule réponse à « où ce compte a-t-il accès ? ».

Une personne a un seul compte pour toutes ses écoles et tous ses rôles : direction,
enseignant, caisse, parent. Un seul rôle est ouvert à la fois, et `user.role` est
celui-là. Un poste est un rôle de travail dans une école ; l'espace parent réunit tous
les enfants. Une école désactivée ne compte pas. Un super administrateur n'a pas d'école.
"""

from __future__ import annotations

from apps.accounts.models import SCHOOL_ROLES, STAFF_ROLES, WORK_ROLES, SchoolAccess, User
from apps.core.rls import AdminReason, admin_context
from apps.tenants.models import School

Status = SchoolAccess.Status
SPACES = tuple(role.value for role in SCHOOL_ROLES)


def _schools_by_space(user: User) -> dict[str, list[School]]:
    """Écoles actives de chaque rôle, la plus ancienne d'abord.

    Lues une fois par requête, puis gardées sur l'utilisateur.
    """
    if not hasattr(user, "_schools_by_space"):
        schools: dict[str, list[School]] = {}
        with admin_context(AdminReason.AUTHENTICATION):
            accesses = SchoolAccess.objects.filter(
                user=user, status=Status.ACCEPTED, is_active=True, school__is_active=True
            ).select_related("school")
            for access in accesses:
                schools.setdefault(access.role, []).append(access.school)
        user._schools_by_space = schools
    return user._schools_by_space


def forget_linked_schools(user: User) -> None:
    """À appeler après un changement d'accès dans la même requête."""
    user.__dict__.pop("_schools_by_space", None)


def linked_schools(user: User) -> list[School]:
    """Écoles actives du rôle ouvert."""
    if user.role not in SCHOOL_ROLES:
        return []
    return _schools_by_space(user).get(user.role, [])


def spaces_of(user: User) -> list[str]:
    """Rôles ouverts à ce compte. Sans aucune école, il garde celui d'origine, vide."""
    if user.role not in SCHOOL_ROLES:
        return []
    schools = _schools_by_space(user)
    return [space for space in SPACES if space in schools] or [user.role]


def posts_of(user: User) -> list[dict]:
    """Postes du compte, par rôle puis par nom d'école."""
    if user.role not in SCHOOL_ROLES:
        return []
    schools = _schools_by_space(user)
    return [
        {"role": role.value, "school": school}
        for role in WORK_ROLES
        for school in sorted(schools.get(role, []), key=lambda item: (item.name, item.pk))
    ]


def pending_spaces(user: User) -> list[str]:
    """Rôles qu'une demande d'école, une fois acceptée, ouvrirait.

    Un poste de direction ou de caisse y figure même s'il est déjà ouvert ailleurs : la
    page de choix est le seul endroit où y répondre.
    """
    if user.role not in SCHOOL_ROLES:
        return []
    with admin_context(AdminReason.AUTHENTICATION):
        asked = set(pending_accesses(user).values_list("role", flat=True))
    opened = set(spaces_of(user)) - set(STAFF_ROLES)
    return [space for space in SPACES if space in asked - opened]


def open_space(user: User, wanted: str | None = None) -> bool:
    """Ouvre le rôle voulu, sinon celui d'origine. `False` si ce compte ne l'a pas.

    Ne change que l'objet en mémoire : le rôle enregistré reste celui d'origine.
    """
    spaces = spaces_of(user)
    if not spaces:
        return True  # super administrateur : rien à choisir
    if wanted and wanted not in spaces:
        return False
    if wanted or user.role not in spaces:
        user.role = wanted or spaces[0]
    return True


def current_school(user: User) -> School | None:
    """École par défaut du rôle ouvert, quand la requête n'en désigne aucune."""
    return next(iter(linked_schools(user)), None)


def pending_accesses(user: User, *roles: str):
    """Écoles qui attendent l'accord du titulaire. À lire en contexte administratif."""
    accesses = SchoolAccess.objects.filter(
        user=user, status=Status.PENDING, is_active=True, school__is_active=True
    )
    return accesses.filter(role__in=roles) if roles else accesses


def can_sign_in(user: User) -> bool:
    """Un compte sans école peut se connecter pour répondre à une demande."""
    if not user.is_active:
        return False
    if user.role not in SCHOOL_ROLES or _schools_by_space(user):
        return True
    with admin_context(AdminReason.AUTHENTICATION):
        return pending_accesses(user).exists()


def has_access(user: User, school_id, *roles: str) -> bool:
    """Compte relié à cette école dans un de ces rôles, actif ou non : règles de cohérence."""
    accesses = user.school_accesses.filter(school=school_id, status=Status.ACCEPTED)
    return accesses.filter(role__in=roles).exists()


def active_parents(school: School):
    """Comptes qui ont accepté l'espace parent de cette école et y ont encore accès."""
    accesses = SchoolAccess.objects.filter(
        school=school, role=User.Role.PARENT, status=Status.ACCEPTED, is_active=True
    )
    return accesses.values("user")
