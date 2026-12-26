"""600 élèves, 15 classes, 20 matières, 6 séquences : 72 000 notes, tout publié.

Le temps retenu est le meilleur de trois essais : il mesure le code, pas la
charge de la machine au moment du test.
"""

import time

import pytest

from apps.core.demo.load import fill_school
from tests.academics.student_helpers import make_classroom
from tests.factories import FeeConfigFactory, FeeInstallmentFactory, UserFactory
from tests.finance.payment_helpers import SCHEDULE
from tests.grades.grade_helpers import make_sequence, make_subject, make_teacher

pytestmark = pytest.mark.django_db

ADMIN = "/api/dashboards/admin/"
TEACHER = "/api/dashboards/teacher/"
LIMIT_SECONDS = 0.5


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
    fill_school(school, user, students)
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
