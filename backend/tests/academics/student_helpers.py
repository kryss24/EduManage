"""Socle des tests de l'API des élèves."""

from datetime import date, timedelta

from tests.factories import (
    AcademicYearFactory,
    ClassroomFactory,
    EnrollmentFactory,
    LevelFactory,
    StudentFactory,
    StudentGuardianFactory,
)

URL = "/api/students/"
BIRTH_DATE = (date.today() - timedelta(days=8 * 365)).isoformat()


def make_classroom(school, name="CP1", capacity=None, year=None):
    if year is None:
        year = school.academics_academicyear_set.filter(is_active=True).first()
    if year is None:
        year = AcademicYearFactory(
            school=school, is_active=True, start_date="2026-09-01", end_date="2027-06-30"
        )
    return ClassroomFactory(
        school=school,
        academic_year=year,
        level=LevelFactory(school=school),
        name=name,
        capacity=capacity,
    )


def make_student(classroom, **fields):
    student = StudentFactory(school=classroom.school, **fields)
    EnrollmentFactory(classroom=classroom, student=student)
    StudentGuardianFactory(student=student)
    return student


def guardian(**fields):
    return {"last_name": "Ndongo", "phone": "+237 677889900", **fields}


def payload(classroom, /, **fields):
    return {
        "first_name": "Aline",
        "last_name": "Ndongo",
        "birth_date": BIRTH_DATE,
        "gender": "F",
        "classroom": str(classroom.id),
        "guardians": [guardian(first_name="Claire", relationship="MOTHER")],
        **fields,
    }


def create(client, classroom, /, **fields):
    return client.post(URL, payload(classroom, **fields), format="json")


def patch(client, student, /, **fields):
    return client.patch(f"{URL}{student.id}/", fields, format="json")
