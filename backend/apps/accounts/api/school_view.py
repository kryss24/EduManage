"""Comptes tels qu'une école doit les voir.

Un compte créé ailleurs s'affiche avec ce que cette école a saisi elle-même :
ni le nom, ni le téléphone, ni le rôle, ni l'ancienneté connus d'une autre école.
"""

from __future__ import annotations

from copy import copy

from django.contrib.postgres.expressions import ArraySubquery
from django.db.models import Case, DateTimeField, F, OuterRef, Q, Subquery, Value, When
from django.db.models.functions import Coalesce

from apps.accounts.models import SchoolAccess, User
from apps.tenants.models import School

TYPED_BY_SCHOOL = ("first_name", "last_name", "phone")


def accounts_seen_by(school: School):
    """Comptes de l'école et comptes partagés qui lui sont reliés, demandes en attente comprises."""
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
        User.objects.filter(Q(school=school) | Q(pk__in=linked))
        .select_related("school")
        .annotate(
            **shown,
            shown_role=Coalesce(Subquery(access.values("role")[:1]), F("role")),
            shown_roles=ArraySubquery(access.values("role")),
            # Deux espaces donnés par cette école : actif tant qu'il en reste un.
            shown_is_active=Coalesce(
                Subquery(access.order_by("-is_active").values("is_active")[:1]), F("is_active")
            ),
            shown_date_joined=Case(
                When(school=school, then=F("date_joined")),
                default=Subquery(access.values("created_at")[:1]),
                output_field=DateTimeField(),
            ),
            shown_school_id=Value(school.pk),
        )
    )


def as_seen(user: User) -> User:
    """Copie d'affichage, jamais enregistrée. Sans annotation : le compte lui-même."""
    seen = copy(user)
    for name, value in vars(user).items():
        if name.startswith("shown_"):
            setattr(seen, name.removeprefix("shown_"), value)
    return seen
