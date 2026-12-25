"""Élèves, inscriptions et tuteurs d'une école de démonstration."""

from datetime import date

from apps.academics.models import (
    Enrollment,
    Gender,
    Guardian,
    Relationship,
    Student,
    StudentGuardian,
)
from apps.accounts.models import User

from .context import DemoContext
from .data import (
    FIRST_NAMES_FEMALE,
    GUARDIANS_PER_SCHOOL,
    STUDENTS_PER_CLASSROOM,
    make_phone,
    random_name,
)


def _seed_student(ctx: DemoContext, number, level_order):
    rng = ctx.rng
    gender = rng.choice([Gender.MALE, Gender.FEMALE])
    first_name, last_name = random_name(rng, gender)
    birth_date = date(2020 - level_order, rng.randint(1, 12), rng.randint(1, 28))
    return ctx.get_or_create(
        Student,
        "students",
        {
            "first_name": first_name,
            "last_name": last_name,
            "gender": gender,
            "birth_date": birth_date,
        },
        school=ctx.school,
        matricule=f"DEMO-{ctx.config['code']}-{number:04d}",
    )


def seed_students(ctx: DemoContext, year, classrooms):
    """Crée les élèves et les inscrit dans leur classe."""
    students = []
    for classroom in classrooms:
        for _ in range(STUDENTS_PER_CLASSROOM):
            student = _seed_student(ctx, len(students) + 1, classroom.level.order)
            students.append(student)
            ctx.get_or_create(
                Enrollment,
                "enrollments",
                {"classroom": classroom},
                student=student,
                academic_year=year,
            )
    return students


def _group_siblings(rng, students):
    """Répartit une partie des élèves en fratries de 1 à 3."""
    shuffled = list(students)
    rng.shuffle(shuffled)
    groups = []
    for _ in range(GUARDIANS_PER_SCHOOL):
        if not shuffled:
            break
        size = min(rng.choice([1, 1, 2, 3]), len(shuffled))
        groups.append(shuffled[:size])
        shuffled = shuffled[size:]
    return groups


def seed_guardians(ctx: DemoContext, students):
    # Décalage déterministe par école pour que les deux écoles ne génèrent
    # jamais le même numéro de téléphone (clé naturelle).
    code_offset = {"A": 0, "B": 1000}[ctx.config["code"]]

    for number, children in enumerate(_group_siblings(ctx.rng, students), start=1):
        gender = ctx.rng.choice([Gender.MALE, Gender.FEMALE])
        first_name, last_name = random_name(ctx.rng, gender)
        # Un tuteur sur deux possède un compte.
        user = None
        if number % 2 == 0:
            user = ctx.user(f"parent{number}", User.Role.PARENT, first_name, last_name)
        guardian = ctx.get_or_create(
            Guardian,
            "guardians",
            {"first_name": first_name, "last_name": last_name, "user": user},
            school=ctx.school,
            phone=make_phone(code_offset + number),
        )
        relationship = Relationship.FATHER if gender == Gender.MALE else Relationship.MOTHER
        for student in children:
            ctx.get_or_create(
                StudentGuardian,
                "student_guardians",
                {"relationship": relationship},
                student=student,
                guardian=guardian,
            )

    _seed_remaining_guardians(ctx, students, code_offset)


def _seed_remaining_guardians(ctx: DemoContext, students, code_offset):
    """Une mère pour chaque élève encore sans tuteur : l'API en exige un.

    Aucun tirage au sort, pour ne pas changer le reste du jeu de données.
    """
    linked = set(
        StudentGuardian.objects.for_school(ctx.school).values_list("student_id", flat=True)
    )
    for index, student in enumerate(students):
        if student.pk in linked:
            continue
        guardian = ctx.get_or_create(
            Guardian,
            "guardians",
            {
                "first_name": FIRST_NAMES_FEMALE[index % len(FIRST_NAMES_FEMALE)],
                "last_name": student.last_name,
            },
            school=ctx.school,
            phone=make_phone(code_offset + 100 + index),
        )
        ctx.get_or_create(
            StudentGuardian,
            "student_guardians",
            {"relationship": Relationship.MOTHER},
            student=student,
            guardian=guardian,
        )
