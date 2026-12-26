"""Accès à l'espace parent."""

from rest_framework.permissions import BasePermission, IsAuthenticated

from apps.accounts.features import AccessLevel, access_level_for, level_satisfies
from apps.accounts.models import User
from apps.accounts.school_access import current_school
from apps.communications.children import parent_schools
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin
from apps.tenants.plans import ensure_feature


class IsParent(BasePermission):
    """Compte parent d'au moins une école dont l'offre comprend l'espace parent."""

    message = "Accès strictement réservé à l'espace parent."

    def has_permission(self, request, view):
        if getattr(request.user, "role", None) != User.Role.PARENT:
            return False
        if not parent_schools(request.user):
            ensure_feature(current_school(request.user), "parent_space")
        return True


class IsParentAccount(BasePermission):
    """Tout compte parent, même sans école : il peut encore répondre à une demande."""

    message = IsParent.message

    def has_permission(self, request, view):
        return getattr(request.user, "role", None) == User.Role.PARENT


PARENT_PERMISSIONS = [IsAuthenticated, SchoolIsActive, IsParent]


class ParentScopeMixin(TenantScopedViewSetMixin):
    """Réunit les écoles du parent, au lieu de se limiter à celle de la requête."""

    def limit_to_scope(self, queryset):
        return queryset.filter(school__in=parent_schools(self.request.user))


def is_direction(user: User) -> bool:
    """La direction administre les communications ; l'enseignant ne fait que proposer."""
    return level_satisfies(access_level_for(user.role, "communications"), AccessLevel.ADMIN)


def validated(serializer_class, data, **kwargs) -> dict:
    serializer = serializer_class(data=data, **kwargs)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data
