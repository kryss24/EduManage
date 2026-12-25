"""Calendrier, classes et enseignement d'une école de démonstration."""

from datetime import date

from apps.academics.models import (
    AcademicYear,
    Classroom,
    ClassroomTeacher,
    Gender,
    LanguageSection,
    Level,
    Sequence,
    Subject,
    Teacher,
)
from apps.accounts.models import User

from .context import DemoContext
from .data import (
    ENGLISH_SUBJECTS,
    FRENCH_SUBJECTS,
    LEVELS,
    SEQUENCE_DATES,
    random_name,
    slugify_simple,
)


def seed_calendar(ctx: DemoContext):
    year = ctx.get_or_create(
        AcademicYear,
        "academic_years",
        {"start_date": date(2025, 9, 1), "end_date": date(2026, 6, 30), "is_active": True},
        school=ctx.school,
        label="2025-2026",
    )
    sequences = [
        ctx.get_or_create(
            Sequence,
            "sequences",
            {"start_date": start, "end_date": end},
            academic_year=year,
            number=number,
        )
        for number, (start, end) in enumerate(SEQUENCE_DATES, start=1)
    ]
    return year, sequences


def seed_classrooms(ctx: DemoContext, year):
    levels = [
        ctx.get_or_create(Level, "levels", {"order": order}, school=ctx.school, name=name)
        for name, order in LEVELS
    ]
    names = [(level.name, level) for level in levels]
    if ctx.config["extra_cm2_classroom"]:
        names.append(("CM2 B", levels[-1]))
    return [
        ctx.get_or_create(Classroom, "classrooms", {"level": level}, academic_year=year, name=name)
        for name, level in names
    ]


SALARIES = {LanguageSection.FR: 150_000, LanguageSection.EN: 145_000}


def _seed_teacher(ctx: DemoContext, classroom, section):
    gender = ctx.rng.choice([Gender.MALE, Gender.FEMALE])
    first_name, last_name = random_name(ctx.rng, gender)
    slug = slugify_simple(classroom.name)
    user = ctx.user(
        f"enseignant.{slug}.{section.lower()}", User.Role.TEACHER, first_name, last_name
    )
    return ctx.get_or_create(
        Teacher,
        "teachers",
        {
            "last_name": last_name,
            "first_name": first_name,
            "language_section": section,
            "email": user.email,
            "monthly_salary": SALARIES[section],
        },
        user=user,
    )


def seed_teaching(ctx: DemoContext, classroom):
    """Un enseignant par section linguistique, avec ses matières."""
    sections = [(LanguageSection.FR, FRENCH_SUBJECTS), (LanguageSection.EN, ENGLISH_SUBJECTS)]
    for section, subjects in sections:
        teacher = _seed_teacher(ctx, classroom, section)
        ctx.get_or_create(
            ClassroomTeacher,
            "classroom_teachers",
            {"teacher": teacher},
            classroom=classroom,
            section=section,
        )
        for name, coefficient in subjects:
            ctx.get_or_create(
                Subject,
                "subjects",
                {"teacher": teacher, "coefficient": coefficient},
                classroom=classroom,
                name=name,
            )
