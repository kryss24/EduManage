"""La direction qui enseigne peut valider ses propres notes : c'est dit, et gardé."""

import pytest

from apps.core.models import AuditLog
from tests.academics.student_helpers import make_classroom
from tests.communications.post_helpers import at, give
from tests.factories import SchoolFactory

from .grade_helpers import make_teacher
from .workflow_helpers import WORKFLOW, publish, submit, target, validate

pytestmark = pytest.mark.django_db


@pytest.fixture
def director(subject, school):
    """Enseigne la matière de la classe et dirige l'école."""
    give(subject.teacher.user, school, "SCHOOL_ADMIN")
    return subject.teacher.user


@pytest.fixture
def client(auth_client, director, school):
    client = auth_client(director)
    client.credentials(
        **client._credentials, HTTP_X_SPACE="SCHOOL_ADMIN", HTTP_X_SCHOOL_ID=str(school.pk)
    )
    return client


def flags(detail):
    return (
        detail["summary"]["own_grades"],
        [row["own_grades"] for row in detail["subjects"]],
        {event["action"]: event["own_grades"] for event in detail["history"]},
    )


def test_validating_own_grades_is_recorded_for_good(
    client, direction, subject, classroom, sequence, complete, school
):
    make_classroom(school, "Autre")
    submit(client, classroom, sequence)
    detail = validate(client, classroom, sequence).json()
    assert flags(detail) == (True, [True], {"SUBMITTED": False, "VALIDATED": True})
    assert AuditLog.objects.get(action="validate_grades").metadata["own_grades"] is True
    rows = client.get(WORKFLOW).json()["results"]
    assert {row["classroom_name"]: row["own_grades"] for row in rows} == {
        classroom.name: True,
        "Autre": False,
    }
    # Vu par une collègue de la direction, puis après un changement d'enseignant.
    published = publish(direction, classroom, sequence).json()
    history = {"SUBMITTED": False, "VALIDATED": True, "PUBLISHED": False}
    assert flags(published) == (False, [False], history)
    subject.teacher = make_teacher(classroom, "EN")
    subject.save()
    detail = client.get(f"{WORKFLOW}detail/", target(classroom, sequence)).json()
    assert flags(detail) == (False, [False], history)


def test_validating_the_grades_of_others(direction, classroom, sequence, complete):
    submit(direction, classroom, sequence)
    detail = validate(direction, classroom, sequence).json()
    assert flags(detail) == (False, [False], {"SUBMITTED": False, "VALIDATED": False})
    assert AuditLog.objects.get(action="validate_grades").metadata["own_grades"] is False


def test_grades_go_to_the_school_of_the_grid(auth_client, director, subject, sequence, students):
    """Notes saisies hors connexion : elles partent avec le poste d'enseignant."""
    client = auth_client(director)
    path = "/api/grades/grid/"
    query = {"subject": str(subject.pk), "sequence": str(sequence.pk)}
    assert client.get(path, query, headers=at("TEACHER", subject.school)).status_code == 200
    assert client.get(path, query, headers=at("TEACHER", SchoolFactory())).status_code == 404
