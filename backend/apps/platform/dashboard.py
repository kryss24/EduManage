"""Vue globale d'EduManage : effectifs et usage. Aucun nom de personne, aucun montant."""

from __future__ import annotations

import datetime
from collections import defaultdict

from django.db.models import Count, F, Max, Min, Q, Sum
from django.db.models.functions import TruncWeek
from django.utils import timezone

from apps.academics.models import AcademicYear, Classroom, Enrollment, Teacher
from apps.accounts.models import SchoolAccess, User
from apps.core.models import AuditLog
from apps.finance.models import Payment
from apps.grades.models import ClassroomSequence, Grade
from apps.tenants.models import School
from apps.tenants.plans import limits_for

from .models import ActiveDay, UsageCounter
from .modules import MEASURED_MODULES
from .usage import RESPONSE_BOUNDS_MS

WEEKS = 12
MODULE_DAYS = 30
ACTIVE_DAYS = 7
DAYS, SLOTS = 7, 6


def _by_school(queryset, value) -> dict:
    return dict(queryset.order_by().values_list("school").annotate(value))


def _first(queryset) -> dict:
    return _by_school(queryset, Min("created_at"))


def _steps() -> dict[str, dict]:
    """Date de chaque première fois, par école."""
    connected = AuditLog.objects.filter(
        action="login_success",
        user__school_accesses__role=User.Role.PARENT,
        user__school_accesses__status=SchoolAccess.Status.ACCEPTED,
    )
    return {
        "classrooms": _first(Classroom.objects),
        "students": _first(Enrollment.objects),
        "teachers": _first(Teacher.objects),
        "grades": _first(Grade.objects),
        "payment": _first(Payment.objects),
        "results": _by_school(
            ClassroomSequence.objects.filter(published_at__isnull=False), Min("published_at")
        ),
        # Un parent de deux écoles compte pour les deux.
        "parent": dict(
            connected.order_by()
            .values_list("user__school_accesses__school")
            .annotate(Min("created_at"))
        ),
    }


def _activity(today: datetime.date) -> tuple[dict, dict]:
    """Dernière action de chaque école, et personnes actives ces derniers jours."""
    own_logs = AuditLog.objects.exclude(user__role=User.Role.SUPER_ADMIN).filter(
        user__isnull=False, school__isnull=False
    )
    last = _by_school(own_logs, Max("created_at"))
    for school_id, day in _by_school(ActiveDay.objects, Max("day")).items():
        # La mesure ne garde que le jour : elle ne sert que si le journal est plus ancien.
        seen = datetime.datetime.combine(day, datetime.time(), datetime.UTC)
        if school_id not in last or last[school_id].date() < day:
            last[school_id] = seen
    recent = ActiveDay.objects.filter(day__gt=today - datetime.timedelta(days=ACTIVE_DAYS))
    return last, _by_school(recent, Count("user", distinct=True))


def _schools(today: datetime.date) -> list[dict]:
    active_year = Q(academic_year__is_active=True)
    counts = {
        "classrooms_count": _by_school(Classroom.objects.filter(active_year), Count("id")),
        "students_count": _by_school(
            Enrollment.objects.filter(active_year, student__is_active=True), Count("id")
        ),
        "teachers_count": _by_school(Teacher.objects.filter(is_active=True), Count("id")),
    }
    years = dict(AcademicYear.objects.filter(is_active=True).values_list("school", "label"))
    steps = _steps()
    last, users = _activity(today)
    rows = []
    for school in School.objects.order_by("name", "id"):
        limits = limits_for(school)
        rows.append(
            {
                "school": school,
                "academic_year_label": years.get(school.pk),
                **{name: found.get(school.pk, 0) for name, found in counts.items()},
                "classrooms_limit": limits.classrooms,
                "students_limit": limits.students,
                "last_activity_at": last.get(school.pk),
                "active_users_count": users.get(school.pk, 0),
                "steps": {name: dates.get(school.pk) for name, dates in steps.items()},
            }
        )
    return rows


def _weeks(today: datetime.date) -> list[datetime.date]:
    monday = today - datetime.timedelta(days=today.weekday())
    return [monday - datetime.timedelta(weeks=n) for n in reversed(range(WEEKS))]


def _roles(weeks: list[datetime.date]) -> list[dict]:
    accounts = dict(
        SchoolAccess.objects.filter(
            status=SchoolAccess.Status.ACCEPTED,
            is_active=True,
            school__is_active=True,
            user__is_active=True,
        )
        .order_by()
        .values_list("role")
        .annotate(Count("user", distinct=True))
    )
    active = {
        (role, week): count
        for role, week, count in ActiveDay.objects.filter(day__gte=weeks[0], school__is_active=True)
        .annotate(week=TruncWeek("day"))
        .order_by()
        .values_list("role", "week")
        .annotate(Count("user", distinct=True))
    }
    return [
        {
            "role": role,
            "accounts_count": accounts.get(role, 0),
            "weekly_active": [active.get((role, week), 0) for week in weeks],
        }
        for role in (User.Role.SCHOOL_ADMIN, User.Role.TEACHER, User.Role.CASHIER, User.Role.PARENT)
    ]


def percentile_95(boxes: list[int]) -> int | None:
    """Borne sous laquelle se trouvent 95 % des réponses ; la dernière si elles la dépassent."""
    total, seen = sum(boxes), 0
    for count, bound in zip(boxes, [*RESPONSE_BOUNDS_MS, RESPONSE_BOUNDS_MS[-1]], strict=True):
        seen += count
        if total and seen >= total * 0.95:
            return bound
    return None


def _usage(today: datetime.date) -> tuple[list[dict], list[list[int]]]:
    counters = UsageCounter.objects.filter(
        day__gt=today - datetime.timedelta(days=MODULE_DAYS), school__is_active=True
    )
    boxes: dict[str, list[int]] = defaultdict(lambda: [0] * (len(RESPONSE_BOUNDS_MS) + 1))
    totals = {
        row["module"]: row
        for row in counters.order_by()
        .values("module")
        .annotate(
            schools_count=Count("school", distinct=True),
            actions_count=Sum("actions"),
            errors_count=Sum("errors"),
            **{f"box_{i}": Sum(F(f"responses__{i}")) for i in range(len(RESPONSE_BOUNDS_MS) + 1)},
        )
    }
    for module, row in totals.items():
        boxes[module] = [row[f"box_{i}"] for i in range(len(RESPONSE_BOUNDS_MS) + 1)]
    modules = [
        {
            "module": module,
            "schools_count": totals.get(module, {}).get("schools_count", 0),
            "actions_count": totals.get(module, {}).get("actions_count", 0),
            "errors_count": totals.get(module, {}).get("errors_count", 0),
            "response_ms": percentile_95(boxes[module]),
        }
        for module in MEASURED_MODULES
    ]
    hours = [[0] * SLOTS for _ in range(DAYS)]
    for day, slot, actions in (
        counters.order_by().values_list("day", "slot").annotate(Sum("actions"))
    ):
        hours[day.weekday()][slot] += actions
    return modules, hours


def platform_dashboard() -> dict:
    """À lire en contexte administratif."""
    today = timezone.localdate()
    schools, weeks = _schools(today), _weeks(today)
    active = [row for row in schools if row["school"].is_active]
    modules, busy_hours = _usage(today)
    teachers = Teacher.objects.filter(is_active=True, school__is_active=True)
    # Une personne de deux écoles y a deux fiches, mais un seul compte.
    people = teachers.aggregate(
        accounts=Count("user", distinct=True), others=Count("id", filter=Q(user__isnull=True))
    )
    roles = _roles(weeks)
    return {
        "active_schools_count": len(active),
        "inactive_schools_count": len(schools) - len(active),
        "students_count": sum(row["students_count"] for row in active),
        "teachers_count": people["accounts"] + people["others"],
        "parents_count": next(r["accounts_count"] for r in roles if r["role"] == User.Role.PARENT),
        "schools": schools,
        "weeks": weeks,
        "roles": roles,
        "modules": modules,
        "busy_hours": busy_hours,
    }
