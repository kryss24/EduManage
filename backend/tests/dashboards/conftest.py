"""Scène commune : deux classes, deux séquences, dont une à moitié publiée."""

import pytest

from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import UserFactory
from tests.finance.conftest import december  # noqa: F401
from tests.grades.conftest import auth_client, direction  # noqa: F401
from tests.grades.grade_helpers import make_sequence, make_subject
from tests.grades.workflow_helpers import grade_class, publish_all, submit


class Scene:
    """CP1 : trois élèves, séquence 1 publiée, séquence 2 soumise.
    CP2 : un élève, séquence 1 publiée, séquence 2 ouverte et vide."""

    def __init__(self, school, client):
        self.first, self.second = make_classroom(school, "CP1"), make_classroom(school, "CP2")
        self.year = self.first.academic_year
        self.sequences = [make_sequence(self.year, number) for number in (1, 2)]
        self.maths = make_subject(self.first)
        self.reading = make_subject(self.second, name="Lecture")
        genders = [("Abena", "F"), ("Biyong", "M"), ("Fotso", "F")]
        self.students = [
            make_student(self.first, last_name=name, gender=gender) for name, gender in genders
        ]
        self.alone = make_student(self.second, last_name="Zang", gender="M")
        one, two = self.sequences
        grade_class(self.maths, one, self.students, "12", "15", "9")
        grade_class(self.reading, one, [self.alone], "20")
        publish_all(client, self.first, one)
        publish_all(client, self.second, one)
        grade_class(self.maths, two, self.students, "2", "2", "2")
        assert submit(client, self.first, two).status_code == 200


@pytest.fixture
def scene(school, december, direction):  # noqa: F811
    return Scene(school, direction)


@pytest.fixture
def teacher(auth_client, scene):  # noqa: F811
    return auth_client(scene.maths.teacher.user)


@pytest.fixture
def cashier(auth_client, school):  # noqa: F811
    return auth_client(UserFactory(school=school, role="CASHIER"))
