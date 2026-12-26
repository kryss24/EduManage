"""Grande école fictive, pour mesurer les temps de réponse.

Les lignes nombreuses sont créées par PostgreSQL lui-même : 72 000 notes en
quelques secondes, au lieu de plusieurs minutes par l'ORM.
"""

from collections import Counter
from datetime import date, timedelta
from random import Random

from django.contrib.auth.hashers import make_password
from django.db import connection
from django.utils import timezone

from apps.academics.models import Relationship
from apps.accounts.models import User
from apps.finance.models import FeeConfig
from apps.tenants.models import School

from .context import DemoContext
from .finance import seed_fees

PREFIX = "[CHARGE]"
DOMAIN = "charge.example.test"
SEQUENCES = 6
PARENTS = 60
PUBLISHED = 5  # la dernière séquence reste ouverte à la saisie

STUDENTS = """
INSERT INTO academics_student (id, created_at, updated_at, school_id, matricule, last_name,
                               first_name, birth_date, gender, photo, is_active)
SELECT gen_random_uuid(), now(), now(), %(school)s, 'CHG' || lpad(n::text, 5, '0'),
       'Nom' || n, 'Prénom', '2018-01-01', CASE WHEN n %% 2 = 0 THEN 'F' ELSE 'M' END, '', true
FROM generate_series(1, %(students)s) n;
WITH s AS (SELECT id, row_number() OVER (ORDER BY matricule) n FROM academics_student
           WHERE school_id = %(school)s),
     c AS (SELECT id, academic_year_id y, row_number() OVER (ORDER BY name) n, count(*) OVER () k
           FROM academics_classroom WHERE school_id = %(school)s)
INSERT INTO academics_enrollment (id, created_at, updated_at, school_id, student_id, classroom_id,
                                  academic_year_id)
SELECT gen_random_uuid(), now(), now(), %(school)s, s.id, c.id, c.y
FROM s JOIN c ON c.n = 1 + s.n %% c.k;
"""
GRADES = """
INSERT INTO grades_grade (id, created_at, updated_at, school_id, student_id, subject_id,
                          sequence_id, value, graded_on, entered_by_id)
SELECT gen_random_uuid(), now(), now(), %(school)s, e.student_id, m.id, q.id, 12, now(), %(user)s
FROM academics_enrollment e JOIN academics_subject m USING (classroom_id)
JOIN academics_sequence q USING (academic_year_id) WHERE e.school_id = %(school)s;
INSERT INTO grades_reportcard (id, created_at, updated_at, school_id, student_id, classroom_id,
                               sequence_id, average, class_average, rank, class_size, appreciation,
                               pass_threshold, published_at)
SELECT gen_random_uuid(), now(), now(), %(school)s, e.student_id, e.classroom_id, q.id, 12, 12, 1,
       40, 'Assez bien', 10, now()
FROM academics_enrollment e JOIN academics_sequence q USING (academic_year_id)
WHERE e.school_id = %(school)s AND q.number <= %(published)s;
INSERT INTO grades_reportcardline (id, created_at, updated_at, school_id, report_card_id,
                                   subject_id, subject_name, teacher_name, coefficient, value,
                                   class_average, appreciation)
SELECT gen_random_uuid(), now(), now(), %(school)s, r.id, m.id, m.name, 'Enseignant', 1, 12, 12, ''
FROM grades_reportcard r JOIN academics_subject m USING (classroom_id)
WHERE r.school_id = %(school)s;
INSERT INTO grades_classroomsequence (id, created_at, updated_at, school_id, classroom_id,
                                      sequence_id, status, published_at, last_return_comment)
SELECT gen_random_uuid(), now(), now(), %(school)s, c.id, q.id, 'PUBLISHED', now(), ''
FROM academics_classroom c JOIN academics_sequence q USING (academic_year_id)
WHERE c.school_id = %(school)s AND q.number <= %(published)s;
"""
PAYMENTS = """
INSERT INTO finance_payment (id, created_at, updated_at, school_id, student_id, installment_id,
                             amount, payment_method, note, paid_at, cashier_id, status,
                             cancel_reason)
SELECT gen_random_uuid(), now(), now(), %(school)s, e.student_id, i.id, 10000, 'CASH', '',
       now() - interval '1 day' * i.order, %(user)s, 'VALID', ''
FROM academics_enrollment e JOIN finance_feeconfig f USING (classroom_id)
JOIN finance_feeinstallment i ON i.fee_config_id = f.id WHERE e.school_id = %(school)s;
INSERT INTO finance_receipt (id, created_at, updated_at, school_id, payment_id, number, issued_at,
                             integrity_code)
SELECT gen_random_uuid(), now(), now(), %(school)s, p.id,
       'CHG-' || row_number() OVER (ORDER BY p.id), p.paid_at, '0000-0000-0000-0000'
FROM finance_payment p WHERE p.school_id = %(school)s;
"""


def fill_school(school, user, students: int, published: int = SEQUENCES) -> None:
    """Élèves, notes, bulletins et paiements d'une école qui a déjà ses classes."""
    params = {
        "school": school.id,
        "user": user.id,
        "students": students,
        "published": published,
    }
    with connection.cursor() as cursor:
        for script in (STUDENTS, GRADES, PAYMENTS):
            cursor.execute(script, params)
        # Sans statistiques, PostgreSQL choisirait de mauvais plans.
        cursor.execute("ANALYZE")


def _calendar(ctx: DemoContext, today: date):
    """Année scolaire en cours et six séquences égales."""
    first = today.year if today.month >= 9 else today.year - 1
    start = date(first, 9, 1)
    year = ctx.school.academics_academicyear_set.create(
        label=f"{first}-{first + 1}",
        start_date=start,
        end_date=date(first + 1, 6, 30),
        is_active=True,
    )
    for number in range(SEQUENCES):
        begin = start + timedelta(days=50 * number)
        ctx.school.academics_sequence_set.create(
            academic_year=year,
            number=number + 1,
            start_date=begin,
            end_date=begin + timedelta(days=49),
        )
    return year


def _classroom(ctx: DemoContext, year, level, number: int, subjects: int):
    """Une classe, ses deux maîtres et ses matières partagées entre eux."""
    room = ctx.school.academics_classroom_set.create(
        academic_year=year, level=level, name=f"Classe {number:02d}"
    )
    teachers = []
    for section in ("FR", "EN"):
        account = ctx.user(
            f"enseignant{number}.{section.lower()}", User.Role.TEACHER, "Maître", f"{number}"
        )
        teacher = ctx.school.academics_teacher_set.create(
            user=account,
            first_name="Maître",
            last_name=f"{number} {section}",
            email=account.email,
            language_section=section,
        )
        ctx.school.academics_classroomteacher_set.create(
            classroom=room, teacher=teacher, section=section
        )
        teachers.append(teacher)
    for index in range(subjects):
        ctx.school.academics_subject_set.create(
            classroom=room,
            teacher=teachers[index % 2],
            name=f"Matière {index + 1:02d}",
            coefficient=1,
        )
    return room


def _parents(ctx: DemoContext) -> int:
    """Un compte par parent, avec deux enfants chacun quand l'école est assez grande."""
    students = list(ctx.school.academics_student_set.order_by("matricule")[: 2 * PARENTS])
    # Le même hachage pour tous : le calculer soixante fois prendrait dix secondes.
    password = make_password(ctx.password)
    for number, child in enumerate(students[:PARENTS], start=1):
        account = ctx.school.users.create(
            email=f"parent{number}@{DOMAIN}",
            password=password,
            role=User.Role.PARENT,
            first_name="Parent",
            last_name=f"{number}",
        )
        guardian = ctx.school.academics_guardian_set.create(
            user=account,
            first_name="Parent",
            last_name=f"{number}",
            phone=f"+2376900{number:05d}",
        )
        for student in [child, *students[PARENTS + number - 1 : PARENTS + number]]:
            ctx.school.academics_studentguardian_set.create(
                student=student, guardian=guardian, relationship=Relationship.MOTHER
            )
    return min(len(students), PARENTS)


def seed_load_school(password: str, classrooms=15, subjects=20, students=600) -> dict:
    school = School.objects.create(
        name=f"{PREFIX} Grande école", city="Douala", plan=School.Plan.PREMIUM
    )
    ctx = DemoContext(school, {"domain": DOMAIN}, password, Random(0), Counter())
    director = ctx.user("direction", User.Role.SCHOOL_ADMIN, "Direction", "Charge")
    ctx.user("caisse", User.Role.CASHIER, "Caisse", "Charge")
    year = _calendar(ctx, timezone.localdate())
    level = school.academics_level_set.create(name="CP", order=1)
    rooms = [_classroom(ctx, year, level, n, subjects) for n in range(1, classrooms + 1)]
    seed_fees(ctx, rooms)
    fill_school(school, director, students, PUBLISHED)
    parents = _parents(ctx)
    return {
        "classes": len(rooms),
        "matières": classrooms * subjects,
        "élèves": students,
        "parents": parents,
        "notes": school.grades_grade_set.count(),
        "paiements": school.finance_payment_set.count(),
        "pensions": FeeConfig.objects.for_school(school).count(),
    }
