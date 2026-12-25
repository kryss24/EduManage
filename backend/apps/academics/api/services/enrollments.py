"""Inscriptions : places disponibles, quota et changement de classe."""

from __future__ import annotations

from apps.academics.models import AcademicYear, Classroom, Enrollment, Student
from apps.finance.models import Payment
from apps.grades.models import Grade
from apps.tenants.models import School
from apps.tenants.plans import ensure_quota

from .errors import AcademicConflictError, check_year_not_archived


def lock_school(school: School) -> School:
    """Met en file les écritures sur les élèves d'une même école.

    Ce verrou unique protège à la fois le quota, les places d'une classe et la
    réutilisation d'un tuteur par son téléphone.
    """
    return School.objects.select_for_update(no_key=True).get(pk=school.pk)


def ensure_seat(classroom: Classroom, student: Student | None = None) -> None:
    """Lève 409 `classroom_full` si la classe n'a plus de place pour l'élève."""
    if classroom.capacity is None:
        return
    enrolled = classroom.enrollments.filter(student__is_active=True)
    if student is not None:
        enrolled = enrolled.exclude(student=student)
    if enrolled.count() >= classroom.capacity:
        raise AcademicConflictError(
            f"La classe {classroom.name} est complète ({classroom.capacity} places).",
            code="classroom_full",
        )


def enroll(student: Student, classroom: Classroom) -> dict | None:
    """Inscrit l'élève pour l'année de la classe, ou l'y change de classe.

    Renvoie l'ancienne et la nouvelle classe, ou `None` si rien ne change.
    """
    enrollment = (
        Enrollment.objects.select_related("classroom")
        .filter(student=student, academic_year=classroom.academic_year_id)
        .first()
    )
    if enrollment is not None and enrollment.classroom_id == classroom.id:
        return None

    year = AcademicYear.objects.select_for_update(no_key=True).get(pk=classroom.academic_year_id)
    check_year_not_archived(year)
    if student.is_active:
        ensure_seat(classroom, student)

    if enrollment is None:
        if student.is_active:
            ensure_quota(student.school, "students", academic_year=year)
        Enrollment.objects.create(school=student.school, student=student, classroom=classroom)
        return {"old": None, "new": str(classroom.id)}

    if Grade.objects.filter(
        student=student, subject__classroom_id=enrollment.classroom_id
    ).exists():
        raise AcademicConflictError(
            "Cet élève a déjà des notes dans sa classe actuelle : il ne peut plus en changer "
            "cette année.",
            code="student_has_grades",
        )
    if Payment.objects.filter(
        student=student,
        installment__fee_config__classroom=enrollment.classroom_id,
        status=Payment.Status.VALID,
    ).exists():
        raise AcademicConflictError(
            "Cet élève a déjà payé une partie de la pension de sa classe actuelle : annulez "
            "d'abord ces paiements pour le changer de classe.",
            code="student_has_payments",
        )
    old_id = str(enrollment.classroom_id)
    enrollment.classroom = classroom
    enrollment.save()
    return {"old": old_id, "new": str(classroom.id)}


def ensure_can_reactivate(student: Student, new_classroom: Classroom | None) -> None:
    """Un élève réactivé reprend une place : quota et capacité s'appliquent.

    À appeler avant d'enregistrer `is_active`, sinon l'élève se compte lui-même.
    """
    enrollment = (
        Enrollment.objects.select_related("classroom", "academic_year")
        .filter(student=student, academic_year__is_active=True)
        .first()
    )
    if enrollment is None:
        return
    ensure_quota(student.school, "students", academic_year=enrollment.academic_year)
    changes_class = (
        new_classroom is not None and new_classroom.academic_year_id == enrollment.academic_year_id
    )
    if not changes_class:
        ensure_seat(enrollment.classroom, student)
