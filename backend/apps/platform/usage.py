"""Mesure d'usage : qui se sert de quoi, sans garder ce que la personne a fait.

Écrite après la réponse, hors de la transaction de la requête : un échec de la mesure ne
change jamais la réponse, et un compteur partagé n'est verrouillé qu'un instant.
"""

from __future__ import annotations

import datetime
import logging
import re
from bisect import bisect_left

from django.db import connection, transaction
from django.utils import timezone

from apps.core.rls import AdminReason, admin_context, school_context

from .models import ActiveDay, UsageCounter
from .modules import Module

logger = logging.getLogger("request")

RETENTION_DAYS = 100  # douze semaines, plus celle en cours
RESPONSE_BOUNDS_MS = [100, 200, 300, 400, 600, 800, 1000, 1500, 2000, 3000, 5000, 10000]

# Première règle qui convient. Lue sur la route, jamais sur l'adresse reçue.
_RULES = [
    (r"students/.*/photo/", None),  # une liste en demande jusqu'à cent
    (r"parent/notifications/unread-count/", None),  # demandé chaque minute
    (r".*report-card", Module.REPORT_CARDS),
    (r"documents/", Module.REPORT_CARDS),
    (r"document-templates/", Module.REPORT_CARD_TEMPLATE),
    (r"student-cards/", Module.STUDENT_CARDS),
    (r"honor-rolls/", Module.HONOR_ROLL),
    (r"timetable/|parent/children/.*timetable/", Module.TIMETABLE),
    (r"badges/students/", Module.STUDENT_CARDS),
    (
        r"badges/|attendance/|check-ins/|parent/children/.*(attendance|absence-reasons)/",
        Module.ATTENDANCE,
    ),
    (r"(parent/)?support-requests/", Module.SUPPORT_REQUESTS),
    (r"parent/", Module.PARENT_SPACE),
    (r"school-notices/", Module.NOTICES),
    (r"grades/|.*grades", Module.GRADES),
    (r"salaries/|teachers/me/salaries/", Module.SALARIES),
    (r"reports/", Module.FINANCIAL_REPORTS),
    (r"payments/|fees/", Module.PAYMENTS),
    (r"teachers/|teacher/|subjects/|classrooms/.*teachers/", Module.TEACHERS),
    (r"students/|guardians/|classrooms/|academics/", Module.STUDENTS),
    (r"school-settings/images/", Module.SCHOOL_LOGO),
]
_COMPILED = [(re.compile(f"api/(?:{pattern})"), module) for pattern, module in _RULES]

_COUNT = """
    INSERT INTO platform_usagecounter (school_id, day, slot, module, actions, errors, responses)
    SELECT id, (now() AT TIME ZONE timezone)::date,
           extract(hour FROM now() AT TIME ZONE timezone)::int / 4, %s, 1, %s, %s
    FROM tenants_school WHERE id = %s
    ON CONFLICT (school_id, day, slot, module) DO UPDATE SET
        actions = platform_usagecounter.actions + 1,
        errors = platform_usagecounter.errors + EXCLUDED.errors,
        responses[%s] = platform_usagecounter.responses[%s] + 1
"""
_ACTIVE = """
    INSERT INTO platform_activeday (school_id, user_id, role, day)
    SELECT id, %s, %s, (now() AT TIME ZONE timezone)::date FROM tenants_school WHERE id = %s
    ON CONFLICT DO NOTHING
"""


def module_of(route: str) -> Module | None:
    return next((module for pattern, module in _COMPILED if pattern.match(route)), None)


def record_usage(*, school_id, user, module: Module | None, is_error: bool, duration_ms: int):
    """`module` absent : la personne est active, mais rien n'est compté pour un module."""
    try:
        with transaction.atomic(), school_context(school_id), connection.cursor() as cursor:
            cursor.execute(_ACTIVE, [user.pk, user.role, school_id])
            if module is not None:
                box = bisect_left(RESPONSE_BOUNDS_MS, duration_ms)
                first = [int(i == box) for i in range(len(RESPONSE_BOUNDS_MS) + 1)]
                # PostgreSQL numérote un tableau à partir de 1.
                values = [module.value, int(is_error), first, school_id, box + 1, box + 1]
                cursor.execute(_COUNT, values)
    except Exception:
        logger.exception("usage_not_recorded", extra={"event": "usage_not_recorded"})


def delete_old_usage(days: int = RETENTION_DAYS) -> int:
    limit = timezone.localdate() - datetime.timedelta(days=days)
    with admin_context(AdminReason.MAINTENANCE):
        return sum(
            model.objects.filter(day__lt=limit).delete()[0] for model in (UsageCounter, ActiveDay)
        )
