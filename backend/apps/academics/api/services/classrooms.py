"""Classes : suppression protégée."""

from __future__ import annotations

from apps.academics.models import Classroom
from apps.core.audit import record_audit
from apps.grades.models import Grade

from .errors import AcademicConflictError, check_year_not_archived


def delete_classroom(classroom: Classroom, request=None) -> None:
    """Supprime une classe si aucune ressource n'en dépend."""
    check_year_not_archived(classroom.academic_year)

    has_enrollments = classroom.enrollments.exists()
    has_subjects = classroom.subjects.exists()
    has_teachers = classroom.classroom_teachers.exists()
    has_grades = Grade.objects.filter(subject__classroom=classroom).exists()

    if has_enrollments or has_subjects or has_teachers or has_grades:
        raise AcademicConflictError(
            "Impossible de supprimer cette classe car des ressources en dépendent "
            "(inscriptions, matières, affectations ou notes).",
            code="classroom_has_dependencies",
        )

    cls_id = str(classroom.id)
    name = classroom.name
    school = classroom.school

    classroom.delete()

    record_audit(
        request,
        action="delete_classroom",
        entity_type="Classroom",
        entity_id=cls_id,
        metadata={"name": name},
        school=school,
    )
