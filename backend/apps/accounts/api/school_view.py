"""Comptes tels qu'une école doit les voir.

Un compte créé ailleurs s'affiche avec ce que cette école a saisi elle-même :
ni le nom, ni le téléphone, ni le rôle, ni l'ancienneté connus d'une autre école.
"""

from __future__ import annotations

from copy import copy

from django.contrib.postgres.expressions import ArraySubquery
from django.db.models import Case, DateTimeField, Exists, F, OuterRef, Subquery, Value, When

from apps.accounts.models import SchoolAccess, User
from apps.accounts.school_access import SPACES
from apps.tenants.models import School

TYPED_BY_SCHOOL = ("first_name", "last_name", "phone")


def accounts_seen_by(school: School):
    """Comptes reliés à cette école, demandes en attente comprises."""
    access = SchoolAccess.objects.filter(user=OuterRef("pk"), school=school)
    shown = {
        f"shown_{field}": Case(
            When(school=school, then=F(field)),
            default=Subquery(access.values(field)[:1]),
        )
        for field in TYPED_BY_SCHOOL
    }
    linked = SchoolAccess.objects.filter(school=school).values("user")
    return (
        User.objects.filter(pk__in=linked)
        .select_related("school")
        .annotate(
            **shown,
            shown_roles=ArraySubquery(access.values("role")),
            shown_closed_roles=ArraySubquery(access.filter(is_active=False).values("role")),
            # Deux rôles donnés par cette école : actif tant qu'il en reste un.
            shown_is_active=Exists(access.filter(is_active=True)),
            shown_date_joined=Case(
                When(school=school, then=F("date_joined")),
                default=Subquery(access.values("created_at")[:1]),
                output_field=DateTimeField(),
            ),
            shown_school_id=Value(school.pk),
        )
    )


def as_seen(user: User) -> User:
    """Copie d'affichage, jamais enregistrée ; `role` est le premier de `roles`."""
    seen = copy(user)
    for name, value in vars(user).items():
        if name.startswith("shown_"):
            setattr(seen, name.removeprefix("shown_"), value)
    seen.roles.sort(key=SPACES.index)
    seen.closed_roles.sort(key=SPACES.index)
    seen.role = seen.roles[0]
    return seen
