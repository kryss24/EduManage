"""Socle des tests de l'API des notes."""

import datetime

from apps.accounts.models import User
from apps.grades.models import Grade
from tests.factories import (
    ClassroomTeacherFactory,
    GradeFactory,
    SequenceFactory,
    SubjectFactory,
    TeacherFactory,
    UserFactory,
)

GRID = "/api/grades/grid/"
STATUSES = "/api/grades/subject-statuses/"
RECORDS = "/api/grades/records/"


def make_teacher(classroom, section="FR"):
    """Enseignant avec un compte, affecté à la classe."""
    user = UserFactory(school=classroom.school, role=User.Role.TEACHER)
    teacher = TeacherFactory(school=classroom.school, user=user, language_section=section)
    ClassroomTeacherFactory(classroom=classroom, teacher=teacher, section=section)
    return teacher


def make_subject(classroom, teacher=None, name="Mathématiques", coefficient=4):
    teacher = teacher or make_teacher(classroom)
    return SubjectFactory(classroom=classroom, teacher=teacher, name=name, coefficient=coefficient)


def make_sequence(year, number=1):
    start = datetime.date.fromisoformat(str(year.start_date)) + datetime.timedelta(
        days=40 * (number - 1)
    )
    return SequenceFactory(
        academic_year=year,
        number=number,
        start_date=start,
        end_date=start + datetime.timedelta(days=30),
    )


def make_grade(student, subject, sequence, value):
    return GradeFactory(
        classroom=subject.classroom,
        student=student,
        subject=subject,
        sequence=sequence,
        value=value,
        entered_by=subject.teacher.user,
    )


def read(client, subject, sequence):
    return client.get(GRID, {"subject": str(subject.id), "sequence": str(sequence.id)})


def line(student, value):
    return {"student": str(student.id), "value": value}


def save(client, subject, sequence, lines, **fields):
    data = {
        "subject": str(subject.id),
        "sequence": str(sequence.id),
        "grades": lines,
        **fields,
    }
    return client.put(GRID, data, format="json")


def stored(student, subject):
    grade = Grade.objects.filter(student=student, subject=subject).first()
    return grade and float(grade.value)
