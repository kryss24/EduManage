"""Création des écoles de démonstration, étape par étape."""

import random
from collections import Counter

from apps.accounts.models import User
from apps.tenants.models import School

from .context import DemoContext
from .data import RNG_SEED, SCHOOLS_CONFIG
from .grades import seed_grades
from .people import seed_guardians, seed_students
from .structure import seed_calendar, seed_classrooms, seed_teaching

STAFF = [
    ("admin", User.Role.SCHOOL_ADMIN, True),
    ("caisse", User.Role.CASHIER, True),
    ("ancienne.caisse", User.Role.CASHIER, False),
]


def _seed_school(ctx: DemoContext):
    year, sequences = seed_calendar(ctx)
    classrooms = seed_classrooms(ctx, year)
    for local_part, role, is_active in STAFF:
        ctx.user(local_part, role, "École", role.label, is_active=is_active)
    for classroom in classrooms:
        seed_teaching(ctx, classroom)
    students = seed_students(ctx, year, classrooms)
    seed_guardians(ctx, students)
    seed_grades(ctx, classrooms, sequences[:2])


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
