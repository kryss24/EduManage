"""Comptes tels qu'une école doit les voir.

Un compte créé ailleurs s'affiche avec ce que cette école a saisi elle-même :
ni le nom, ni le téléphone, ni l'ancienneté connus d'une autre école.
"""

from __future__ import annotations

from copy import copy

from django.db.models import Case, DateTimeField, F, OuterRef, Q, Subquery, Value, When
from django.db.models.functions import Coalesce

from apps.academics.models import Guardian
from apps.accounts.models import SchoolAccess, User
from apps.tenants.models import School

FROM_RECORD = ("first_name", "last_name", "phone")


def accounts_seen_by(school: School):
    """Comptes de l'école et parents qui lui sont reliés, demandes en attente comprises."""
    access = SchoolAccess.objects.filter(user=OuterRef("pk"), school=school)
    record = Guardian.objects.filter(user=OuterRef("pk"), school=school)
    shown = {
        f"shown_{field}": Case(
            When(school=school, then=F(field)),
            default=Coalesce(Subquery(record.values(field)[:1]), Value("")),
        )
        for field in FROM_RECORD
    }
    linked = SchoolAccess.objects.filter(school=school).values("user")
    return (
        User.objects.filter(Q(school=school) | Q(pk__in=linked))
        .select_related("school")
        .annotate(
            **shown,
            shown_is_active=Coalesce(Subquery(access.values("is_active")[:1]), F("is_active")),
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
