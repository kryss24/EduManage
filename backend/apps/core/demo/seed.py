"""Création des écoles de démonstration, étape par étape."""

import random
from collections import Counter

from apps.accounts.models import User
from apps.tenants.models import School, SchoolSettings

from .activities import seed_activities
from .attendance import seed_attendance
from .badges import seed_badges
from .checkins import seed_check_ins
from .communications import seed_communications
from .context import DemoContext
from .data import RNG_SEED, SCHOOLS_CONFIG
from .finance import seed_fees
from .grades import seed_grades
from .identity import seed_logo
from .payments import seed_payments
from .people import seed_guardians, seed_students
from .salaries import seed_salaries
from .structure import seed_calendar, seed_classrooms, seed_teaching
from .timetable import seed_timetable
from .workflow import seed_grade_workflow

STAFF = [
    ("admin", User.Role.SCHOOL_ADMIN, True),
    ("caisse", User.Role.CASHIER, True),
    ("ancienne.caisse", User.Role.CASHIER, False),
]


def _seed_settings(ctx: DemoContext):
    """Réglages d'une seule école : l'autre montre les valeurs par défaut."""
    values = ctx.config.get("settings")
    if values:
        ctx.get_or_create(SchoolSettings, "school_settings", values, school=ctx.school)


def _seed_school(ctx: DemoContext):
    _seed_settings(ctx)
    seed_logo(ctx)
    year, sequences = seed_calendar(ctx)
    classrooms = seed_classrooms(ctx, year)
    for local_part, role, is_active in STAFF:
        ctx.user(local_part, role, "École", role.label, is_active=is_active)
    for classroom in classrooms:
        seed_teaching(ctx, classroom)
    seed_timetable(ctx, year, classrooms)
    students = seed_students(ctx, year, classrooms)
    seed_guardians(ctx, students)
    seed_attendance(ctx, classrooms)
    seed_check_ins(ctx)
    seed_badges(ctx)
    seed_fees(ctx, classrooms)
    seed_payments(ctx, classrooms)
    seed_salaries(ctx)
    seed_grades(ctx, classrooms, sequences[:2])
    seed_grade_workflow(ctx, classrooms, sequences[0])
    seed_communications(ctx, classrooms, students)
    seed_activities(ctx)


def seed_demo_data(password: str) -> Counter:
    # Un seul générateur, à graine fixe : l'ordre des tirages fait partie du
    # jeu de données.
    rng = random.Random(RNG_SEED)
    summary = Counter()
    for config in SCHOOLS_CONFIG:
        school, created = School.objects.get_or_create(
            name=config["name"],
            defaults={"city": config["city"], "plan": School.Plan.STANDARD},
        )
        summary["schools"] += int(created)
        _seed_school(DemoContext(school, config, password, rng, summary))
    return summary
