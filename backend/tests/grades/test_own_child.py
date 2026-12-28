"""Un enseignant peut noter son propre enfant : la direction le voit avant de valider."""

import pytest

from tests.academics.student_helpers import make_classroom
from tests.communications.post_helpers import give
from tests.factories import GuardianFactory, StudentGuardianFactory

from .workflow_helpers import WORKFLOW, submit, target

pytestmark = pytest.mark.django_db


def test_the_direction_is_told(direction, school, subject, classroom, sequence, students, complete):
    make_classroom(school, "Autre")
    path, query = f"{WORKFLOW}detail/", target(classroom, sequence)
    before = direction.get(path, query).json()
    assert before["summary"]["own_child"] is False

    account = subject.teacher.user
    give(account, school, "PARENT")
    record = GuardianFactory(school=school, user=account)
    StudentGuardianFactory(student=students[0], guardian=record)

    assert submit(direction, classroom, sequence).status_code == 200
    after = direction.get(path, query).json()
    assert after["summary"]["own_child"] is True
    assert [row["own_child"] for row in after["subjects"]] == [True]
    rows = direction.get(WORKFLOW).json()["results"]
    assert {row["classroom_name"]: row["own_child"] for row in rows} == {
        classroom.name: True,
        "Autre": False,
    }
