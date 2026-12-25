"""Accès à l'espace parent."""

from rest_framework.permissions import BasePermission, IsAuthenticated

from apps.accounts.features import AccessLevel, access_level_for, level_satisfies
from apps.accounts.models import User
from apps.core.tenancy import SchoolIsActive
from apps.tenants.plans import ensure_feature


class IsParent(BasePermission):
    """Compte parent d'une école dont l'offre comprend l'espace parent."""

    message = "Accès strictement réservé à l'espace parent."

    def has_permission(self, request, view):
        if getattr(request.user, "role", None) != User.Role.PARENT:
            return False
        ensure_feature(request.user.school, "parent_space")
        return True


PARENT_PERMISSIONS = [IsAuthenticated, SchoolIsActive, IsParent]


def is_direction(user: User) -> bool:
    """La direction administre les communications ; l'enseignant ne fait que proposer."""
    return level_satisfies(access_level_for(user.role, "communications"), AccessLevel.ADMIN)


def validated(serializer_class, data, **kwargs) -> dict:
    serializer = serializer_class(data=data, **kwargs)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data
