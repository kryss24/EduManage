"""Tests complets pour l'API des séquences scolaires."""

import datetime

import pytest

from apps.accounts.models import User
from apps.grades.models import Grade
from tests.factories import (
    AcademicYearFactory,
    ClassroomFactory,
    EnrollmentFactory,
    LevelFactory,
    SchoolFactory,
    SequenceFactory,
    StudentFactory,
    SubjectFactory,
    UserFactory,
)

pytestmark = pytest.mark.django_db


@pytest.fixture
def create_sequence(auth_client):
    """Crée une séquence par l'API dans l'année 2025-2026 d'une école."""
    school = SchoolFactory()
    client = auth_client(UserFactory(role=User.Role.SCHOOL_ADMIN, school=school))
    year = AcademicYearFactory(
        school=school,
        label="2025-2026",
        start_date=datetime.date(2025, 9, 1),
        end_date=datetime.date(2026, 6, 30),
    )

    def _create(number, start_date, end_date):
        payload = {
            "academic_year": str(year.id),
            "number": number,
            "start_date": start_date,
            "end_date": end_date,
        }
        return client.post("/api/academics/sequences/", payload, format="json")

    return _create


@pytest.mark.parametrize(
    ("number", "start_date", "end_date", "trimester"),
    [
        (1, "2025-09-01", "2025-10-15", 1),
        (2, "2025-10-16", "2025-11-30", 1),
        (3, "2025-12-01", "2026-01-31", 2),
    ],
)
def test_SEQUENCES_create_computes_trimester(
    create_sequence, number, start_date, end_date, trimester
):
    response = create_sequence(number, start_date, end_date)
    assert response.status_code == 201
    assert response.json()["number"] == number
    assert response.json()["trimester"] == trimester


@pytest.mark.parametrize(
    ("number", "start_date", "end_date", "error_field"),
    [
        pytest.param(1, "2026-02-01", "2026-03-15", "number", id="numero-duplique"),
        pytest.param(0, "2026-02-01", "2026-03-15", "number", id="numero-trop-petit"),
        pytest.param(7, "2026-02-01", "2026-03-15", "number", id="numero-trop-grand"),
        pytest.param(4, "2025-08-15", "2025-08-30", "start_date", id="avant-l-annee"),
        pytest.param(4, "2026-07-01", "2026-07-15", "end_date", id="apres-l-annee"),
        # Sans chevauchement, mais la séquence 4 viendrait après la 5.
        pytest.param(4, "2026-05-01", "2026-05-31", "end_date", id="ordre-incoherent"),
        pytest.param(4, "2025-10-01", "2025-10-31", "non_field_errors", id="chevauchement"),
        pytest.param(4, "2026-03-15", "2026-03-01", "end_date", id="dates-inversees"),
    ],
)
def test_SEQUENCES_create_validations(create_sequence, number, start_date, end_date, error_field):
    assert create_sequence(1, "2025-09-01", "2025-10-15").status_code == 201
    assert create_sequence(5, "2026-04-01", "2026-04-30").status_code == 201

    response = create_sequence(number, start_date, end_date)
    assert response.status_code == 400
    assert list(response.json()) == [error_field]


def test_SEQUENCES_immutable_academic_year(auth_client):
    """L'année scolaire d'une séquence est immuable après création."""
    school = SchoolFactory()
    admin = UserFactory(role=User.Role.SCHOOL_ADMIN, school=school)
    client = auth_client(admin)

    year1 = AcademicYearFactory(
        school=school,
        label="2025-2026",
        start_date=datetime.date(2025, 9, 1),
        end_date=datetime.date(2026, 6, 30),
    )
    year2 = AcademicYearFactory(
        school=school,
        label="2026-2027",
        start_date=datetime.date(2026, 9, 1),
        end_date=datetime.date(2027, 6, 30),
    )

    seq = SequenceFactory(
        academic_year=year1,
        school=school,
        number=1,
        start_date=datetime.date(2025, 9, 1),
        end_date=datetime.date(2025, 10, 15),
    )

    res = client.patch(
        f"/api/academics/sequences/{seq.id}/",
        {"academic_year": str(year2.id)},
        format="json",
    )
    assert res.status_code == 400
    assert "academic_year" in res.json()


def test_SEQUENCES_delete_protection_with_grades(auth_client):
    """Suppression d'une séquence refusée (409) si des notes existent."""
    school = SchoolFactory()
    admin = UserFactory(role=User.Role.SCHOOL_ADMIN, school=school)
    client = auth_client(admin)

    year = AcademicYearFactory(
        school=school,
        label="2025-2026",
        start_date=datetime.date(2025, 9, 1),
        end_date=datetime.date(2026, 6, 30),
    )
    seq = SequenceFactory(
        academic_year=year,
        school=school,
        number=1,
        start_date=datetime.date(2025, 9, 1),
        end_date=datetime.date(2025, 10, 15),
    )
    lvl = LevelFactory(school=school)
    cls = ClassroomFactory(academic_year=year, level=lvl, school=school)
    subj = SubjectFactory(classroom=cls, school=school)
    student = StudentFactory(school=school)
    EnrollmentFactory(student=student, classroom=cls, academic_year=year, school=school)

    # Créer une note attachée à cette séquence
    Grade.objects.create(
        school=school,
        student=student,
        subject=subj,
        sequence=seq,
        value=15.5,
        entered_by=admin,
    )

    # Tentative de suppression de la séquence -> 409
    res = client.delete(f"/api/academics/sequences/{seq.id}/")
    assert res.status_code == 409
    assert "notes y sont associées" in res.json()["detail"]

    # Suppression sans note -> 204
    seq2 = SequenceFactory(
        academic_year=year,
        school=school,
        number=2,
        start_date=datetime.date(2025, 10, 16),
        end_date=datetime.date(2025, 11, 30),
    )
    res2 = client.delete(f"/api/academics/sequences/{seq2.id}/")
    assert res2.status_code == 204
