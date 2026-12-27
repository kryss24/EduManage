"""Écoles et espaces d'un compte : la seule réponse à « où ce compte a-t-il accès ? ».

Un parent ou un enseignant a un seul compte pour toutes ses écoles, et le même s'il
est les deux : un espace par rôle, un seul ouvert à la fois. `user.role` est alors
l'espace ouvert. Les autres rôles n'ont que l'école de leur compte. Une école
désactivée ne compte pas.
"""

from __future__ import annotations

from apps.accounts.models import SHARED_ROLES, SchoolAccess, User
from apps.core.rls import AdminReason, admin_context
from apps.tenants.models import School

Status = SchoolAccess.Status
SPACES = (User.Role.PARENT.value, User.Role.TEACHER.value)


def _schools_by_space(user: User) -> dict[str, list[School]]:
    """Écoles actives de chaque espace, la plus ancienne d'abord.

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
    """Écoles actives de l'espace ouvert."""
    if user.role not in SHARED_ROLES:
        return [user.school] if user.school_id and user.school.is_active else []
    return _schools_by_space(user).get(user.role, [])


def spaces_of(user: User) -> list[str]:
    """Espaces de ce compte. Sans aucune école, il garde celui de son rôle, vide."""
    if user.role not in SHARED_ROLES:
        return []
    schools = _schools_by_space(user)
    return [space for space in SPACES if space in schools] or [user.role]


def pending_spaces(user: User) -> list[str]:
    """Espaces qu'une demande d'école, une fois acceptée, ouvrirait."""
    if user.role not in SHARED_ROLES:
        return []
    with admin_context(AdminReason.AUTHENTICATION):
        asked = set(pending_accesses(user).values_list("role", flat=True))
    return [space for space in SPACES if space in asked and space not in spaces_of(user)]


def open_space(user: User, wanted: str | None = None) -> bool:
    """Ouvre l'espace voulu, sinon celui du compte. `False` si ce compte ne l'a pas.

    Ne change que l'objet en mémoire : le rôle enregistré reste celui d'origine.
    """
    spaces = spaces_of(user)
    if not spaces:
        return True  # direction, caisse : un seul rôle, rien à choisir
    if wanted and wanted not in spaces:
        return False
    if wanted or user.role not in spaces:
        user.role = wanted or spaces[0]
    return True


def current_school(user: User) -> School | None:
    """École par défaut du compte, quand la requête n'en désigne aucune."""
    if user.role not in SHARED_ROLES:
        return user.school
    return next(iter(linked_schools(user)), None)


def pending_accesses(user: User, role: str | None = None):
    """Écoles qui attendent l'accord du titulaire. À lire en contexte administratif."""
    accesses = SchoolAccess.objects.filter(
        user=user, status=Status.PENDING, is_active=True, school__is_active=True
    )
    return accesses.filter(role=role) if role else accesses


def can_sign_in(user: User) -> bool:
    """Un compte sans école peut se connecter pour répondre à une demande."""
    if not user.is_active:
        return False
    if user.role not in SHARED_ROLES:
        return user.role == User.Role.SUPER_ADMIN or bool(linked_schools(user))
    if _schools_by_space(user):
        return True
    with admin_context(AdminReason.AUTHENTICATION):
        return pending_accesses(user).exists()


def has_access(user: User, school_id, role: str) -> bool:
    """Compte relié à cette école dans ce rôle, actif ou non : règles de cohérence.

    Hors parents et enseignants, seule compte l'école du compte.
    """
    if user.role not in SHARED_ROLES:
        return user.school_id == school_id
    return user.school_accesses.filter(school=school_id, role=role, status=Status.ACCEPTED).exists()


def active_parents(school: School):
    """Comptes qui ont accepté l'espace parent de cette école et y ont encore accès."""
    accesses = SchoolAccess.objects.filter(
        school=school, role=User.Role.PARENT, status=Status.ACCEPTED, is_active=True
    )
    return accesses.values("user")
