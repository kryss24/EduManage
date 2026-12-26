"""600 élèves, 15 classes, 20 matières, 6 séquences : 72 000 notes, tout publié.

Le temps retenu est le meilleur de trois essais : il mesure le code, pas la
charge de la machine au moment du test.
"""

import time

import pytest
from django.db import connection

from tests.academics.student_helpers import make_classroom
from tests.factories import FeeConfigFactory, FeeInstallmentFactory, UserFactory
from tests.finance.payment_helpers import SCHEDULE
from tests.grades.grade_helpers import make_sequence, make_subject, make_teacher

pytestmark = pytest.mark.django_db

ADMIN = "/api/dashboards/admin/"
TEACHER = "/api/dashboards/teacher/"
LIMIT_SECONDS = 0.5

STUDENTS = """
INSERT INTO academics_student (id, created_at, updated_at, school_id, matricule, last_name,
                               first_name, birth_date, gender, photo, is_active)
SELECT gen_random_uuid(), now(), now(), %(school)s, 'P' || n, 'Nom' || n, 'Prénom',
       '2018-01-01', CASE WHEN n %% 2 = 0 THEN 'F' ELSE 'M' END, '', true
FROM generate_series(1, %(students)s) n;
WITH s AS (SELECT id, row_number() OVER (ORDER BY id) n FROM academics_student
           WHERE school_id = %(school)s),
     c AS (SELECT id, academic_year_id y, row_number() OVER (ORDER BY id) n, count(*) OVER () k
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
WHERE e.school_id = %(school)s;
INSERT INTO grades_reportcardline (id, created_at, updated_at, school_id, report_card_id,
                                   subject_id, subject_name, teacher_name, coefficient, value,
                                   class_average, appreciation)
SELECT gen_random_uuid(), now(), now(), %(school)s, r.id, m.id, m.name, 'Enseignant', 1, 12, 12, ''
FROM grades_reportcard r JOIN academics_subject m USING (classroom_id)
WHERE r.school_id = %(school)s;
"""
PAYMENTS = """
INSERT INTO finance_payment (id, created_at, updated_at, school_id, student_id, installment_id,
                             amount, payment_method, note, paid_at, cashier_id, status,
                             cancel_reason)
SELECT gen_random_uuid(), now(), now(), %(school)s, e.student_id, i.id, 10000, 'CASH', '',
       '2026-10-01', %(user)s, 'VALID', ''
FROM academics_enrollment e JOIN finance_feeconfig f USING (classroom_id)
JOIN finance_feeinstallment i ON i.fee_config_id = f.id WHERE e.school_id = %(school)s;
"""


def fill(school, user, classrooms, subjects, students):
    """Renvoie un enseignant à qui toutes les matières sont confiées."""
    rooms = [make_classroom(school, f"C{n}") for n in range(classrooms)]
    for number in range(1, 7):
        make_sequence(rooms[0].academic_year, number)
    for room in rooms:
        teacher = make_teacher(room)
        for number in range(subjects):
            make_subject(room, teacher, name=f"Matière {number}")
        config = FeeConfigFactory(classroom=room, total_amount=150_000)
        for order, (label, amount, due) in enumerate(SCHEDULE, start=1):
            FeeInstallmentFactory(
                fee_config=config, order=order, label=label, amount=amount, due_date=due
            )
    params = {"school": school.id, "user": user.id, "students": students}
    with connection.cursor() as cursor:
        for script in (STUDENTS, GRADES, PAYMENTS):
            cursor.execute(script, params)
        cursor.execute("ANALYZE")
    return teacher


def best_time(client, url):
    times = []
    for _ in range(3):
        start = time.perf_counter()
        assert client.get(url).status_code == 200
        times.append(time.perf_counter() - start)
    return min(times)


@pytest.mark.performance
def test_answers_under_half_a_second(auth_client, direction, school):
    teacher = fill(school, UserFactory(school=school), 15, 20, 600)
    client = auth_client(teacher.user)
    times = {ADMIN: best_time(direction, ADMIN), TEACHER: best_time(client, TEACHER)}
    print({url: f"{seconds * 1000:.0f} ms" for url, seconds in times.items()})
    assert direction.get(ADMIN).json()["students_count"] == 600
    assert max(times.values()) < LIMIT_SECONDS, times


@pytest.mark.parametrize(("classrooms", "subjects", "students"), [(2, 2, 6), (5, 6, 40)])
def test_query_count_does_not_grow(
    auth_client, direction, school, django_assert_max_num_queries, classrooms, subjects, students
):
    teacher = fill(school, UserFactory(school=school), classrooms, subjects, students)
    client = auth_client(teacher.user)
    with django_assert_max_num_queries(24):
        assert direction.get(ADMIN).status_code == 200
    with django_assert_max_num_queries(20):
        assert client.get(TEACHER).status_code == 200
