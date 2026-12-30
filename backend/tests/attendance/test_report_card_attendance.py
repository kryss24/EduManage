"""Absences au bulletin : figées avec la séquence."""

import pytest

from apps.grades.models import ReportCard
from tests.grades.workflow_helpers import grade_class, publish_all

from .attendance_helpers import absent, correct, done, justify, late, present

pytestmark = pytest.mark.django_db


@pytest.fixture
def graded(subject, sequence, students):
    grade_class(subject, sequence, students, "12", "15", "12")


def figures(student):
    card = ReportCard.objects.get(student=student)
    return card.absent_minutes, card.unjustified_minutes, card.late_count


def test_the_figures_are_frozen_at_publication(
    direction, teacher, classroom, sequence, students, graded, lessons
):
    abena, biyong, fotso = students
    pk = done(teacher, classroom, absent(abena), late(biyong, 15), absent(fotso))
    assert justify(direction, fotso).status_code == 201
    publish_all(direction, classroom, sequence)
    expected = [(120, 120, 0), (0, 0, 1), (120, 0, 0)]
    assert [figures(student) for student in students] == expected

    correct(direction, pk, present(abena))
    justify(direction, biyong)
    assert [figures(student) for student in students] == expected


def test_no_figure_without_any_call(direction, classroom, sequence, students, graded, lessons):
    publish_all(direction, classroom, sequence)
    assert figures(students[0]) == (None, None, None)


def test_the_pdf_is_produced_before_and_after(
    direction, teacher, classroom, sequence, students, graded, lessons
):
    done(teacher, classroom, absent(students[0]))
    params = {"sequence": str(sequence.pk)}
    url = f"/api/students/{students[0].pk}/report-card.pdf"
    before = direction.get(url, {**params, "preview": "true"})
    publish_all(direction, classroom, sequence)
    after = direction.get(url, params)
    for response in (before, after):
        assert (response.status_code, response["Content-Type"]) == (200, "application/pdf")
