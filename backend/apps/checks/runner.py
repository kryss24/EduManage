"""Lance les contrôles et tient la liste à jour : nouveaux constats, constats réglés."""

from __future__ import annotations

from collections.abc import Iterable
from datetime import date, timedelta

from django.db import transaction
from django.utils import timezone

from apps.academics.api.services.context import school_zone
from apps.academics.api.services.enrollments import lock_school
from apps.tenants.models import School
from apps.tenants.plans import limits_for
from apps.tenants.school_settings import get_school_settings

from .models import Finding, FindingKind
from .rules import DAY_RULES, Checkup, Situation, repeated_absences


def _reopened(finding: Finding, situation: Situation) -> bool:
    """Un constat traité par la direction ne revient jamais ; un constat réglé seul, si."""
    if finding.closed_by_id:
        return False
    changed = finding.closed_at is not None or finding.label != situation.label
    finding.closed_at, finding.label = None, situation.label
    return changed


def _update(school: School, scope, situations: Iterable[Situation]) -> int:
    """`scope` : les constats que ces contrôles viennent de revoir. Rend le nombre de nouveaux."""
    found = {situation.key: situation for situation in situations}
    known = {row.key: row for row in Finding.objects.filter(school=school, key__in=found)}
    now = timezone.now()
    scope.filter(closed_at__isnull=True).exclude(key__in=found).update(
        closed_at=now, updated_at=now
    )
    changed = [row for key, row in known.items() if _reopened(row, found[key])]
    Finding.objects.bulk_update(changed, ["closed_at", "label"])
    new = [
        Finding(
            school=school, kind=item.kind, key=key, label=item.label, day=item.day, **item.links
        )
        for key, item in found.items()
        if key not in known
    ]
    Finding.objects.bulk_create(new, batch_size=500)
    return len(new)


def _check_day(checkup: Checkup, day: date) -> int:
    new = 0
    for setting, (kind, rule) in DAY_RULES.items():
        if getattr(checkup.settings, setting):
            scope = Finding.objects.filter(school=checkup.school, kind=kind, day=day)
            new += _update(checkup.school, scope, rule(checkup, day))
    return new


@transaction.atomic
def check_school(school: School, days: Iterable[date] = ()) -> int:
    """Contrôle ces jours (aujourd'hui par défaut) puis les absences de la séquence."""
    if not limits_for(school).automatic_checks:
        return 0
    school = lock_school(school)
    now = timezone.now().astimezone(school_zone(school))
    checkup = Checkup(school, get_school_settings(school), now)
    new = sum(_check_day(checkup, day) for day in days or [now.date()] if day <= now.date())
    if checkup.settings.check_repeated_absences:
        scope = Finding.objects.filter(school=school, kind=FindingKind.REPEATED_ABSENCES)
        new += _update(school, scope, repeated_absences(checkup, now.date()))
    return new


def last_days(school: School, count: int) -> list[date]:
    today = timezone.now().astimezone(school_zone(school)).date()
    return [today - timedelta(days=offset) for offset in range(count)]
