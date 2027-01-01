"""Affectations des enseignants aux classes : un maître par section."""

from __future__ import annotations

from django.db import transaction
from rest_framework.exceptions import NotFound, ValidationError

from apps.academics.models import AcademicYear, Classroom, ClassroomTeacher, Teacher
from apps.academics.signals import teacher_assigned
from apps.core.audit import record_audit
from apps.scheduling.occupancy import give_lessons_to

from .enrollments import lock_school
from .errors import AcademicConflictError, check_year_not_archived

INACTIVE_TEACHER = "Cet enseignant est désactivé : réactivez-le d'abord."


def lock_open_year(classroom: Classroom) -> AcademicYear:
    """Verrouille l'année de la classe et refuse (409) si elle est archivée."""
    year = AcademicYear.objects.select_for_update(no_key=True).get(pk=classroom.academic_year_id)
    check_year_not_archived(year)
    return year


def _audit(request, action: str, classroom: Classroom, teacher_id, section: str) -> None:
    record_audit(
        request,
        action=action,
        entity_type="Classroom",
        entity_id=classroom.id,
        metadata={"teacher": str(teacher_id), "section": section},
        school=classroom.school,
    )


def add_assignment(classroom: Classroom, teacher: Teacher, request) -> ClassroomTeacher:
    """À appeler sous le verrou de l'école."""
    lock_open_year(classroom)
    section = teacher.language_section
    if classroom.classroom_teachers.filter(section=section).exists():
        raise AcademicConflictError(
            f"La classe {classroom.name} a déjà un enseignant pour la section "
            f"{teacher.get_language_section_display()}.",
            code="section_already_assigned",
        )
    assignment = ClassroomTeacher.objects.create(
        school=classroom.school, classroom=classroom, teacher=teacher, section=section
    )
    _audit(request, "assign_teacher", classroom, teacher.id, section)
    teacher_assigned.send(ClassroomTeacher, classroom=classroom, teacher=teacher)
    return assignment


def remove_assignment(assignment: ClassroomTeacher, request) -> None:
    """À appeler sous le verrou de l'école."""
    classroom = assignment.classroom
    lock_open_year(classroom)
    if classroom.subjects.filter(teacher=assignment.teacher_id).exists():
        raise AcademicConflictError(
            f"Cet enseignant a encore des matières dans la classe {classroom.name} : "
            "confiez-les d'abord à un autre enseignant.",
            code="teacher_has_subjects_in_classroom",
        )
    assignment.delete()
    _audit(request, "unassign_teacher", classroom, assignment.teacher_id, assignment.section)


@transaction.atomic
def assign_teacher(classroom: Classroom, teacher: Teacher, request) -> ClassroomTeacher:
    lock_school(classroom.school)
    teacher.refresh_from_db()
    if not teacher.is_active:
        raise ValidationError({"teacher": [INACTIVE_TEACHER]})
    return add_assignment(classroom, teacher, request)


@transaction.atomic
def unassign_teacher(classroom: Classroom, assignment_id, request) -> None:
    lock_school(classroom.school)
    assignment = classroom.classroom_teachers.filter(pk=assignment_id).first()
    if assignment is None:
        raise NotFound("Affectation introuvable.")
    remove_assignment(assignment, request)


@transaction.atomic
def replace_teacher(
    classroom: Classroom, assignment_id, teacher: Teacher, request
) -> ClassroomTeacher:
    """Donne le poste et ses matières à un autre enseignant : tout ou rien.

    Les notes déjà saisies ne changent pas, ni leur auteur.
    """
    lock_school(classroom.school)
    lock_open_year(classroom)
    assignment = classroom.classroom_teachers.filter(pk=assignment_id).first()
    if assignment is None:
        raise NotFound("Affectation introuvable.")
    teacher.refresh_from_db()
    if not teacher.is_active:
        raise ValidationError({"teacher": [INACTIVE_TEACHER]})
    if teacher.pk == assignment.teacher_id:
        raise ValidationError({"teacher": ["Cet enseignant occupe déjà ce poste."]})
    if teacher.language_section != assignment.section:
        raise ValidationError(
            {"teacher": ["Le remplaçant doit être de la même section linguistique."]}
        )

    old_id = assignment.teacher_id
    subjects = list(classroom.subjects.filter(teacher=old_id))
    assignment.teacher = teacher
    assignment.save()  # d'abord : une matière exige un enseignant affecté
    for subject in subjects:
        subject.teacher = teacher
        subject.save()
    give_lessons_to(subjects, teacher)
    record_audit(
        request,
        action="replace_teacher",
        entity_type="Classroom",
        entity_id=classroom.id,
        metadata={
            "teacher": {"old": str(old_id), "new": str(teacher.id)},
            "section": assignment.section,
            "subjects": [str(subject.id) for subject in subjects],
        },
        school=classroom.school,
    )
    return assignment


def sync_assignments(teacher: Teacher, classrooms: list[Classroom], request) -> None:
    """Aligne les classes de l'année active sur la liste donnée.

    Les affectations des autres années ne changent jamais, que leurs classes
    figurent ou non dans la liste.
    """
    current = {
        assignment.classroom_id: assignment
        for assignment in teacher.classroom_teachers.select_related("classroom__academic_year")
    }
    wanted = {classroom.id: classroom for classroom in classrooms}
    added = [classroom for pk, classroom in wanted.items() if pk not in current]
    if added and not teacher.is_active:
        raise ValidationError({"classroom_ids": [INACTIVE_TEACHER]})
    for classroom in added:
        check_year_not_archived(classroom.academic_year)
        if not classroom.academic_year.is_active:
            raise ValidationError(
                {"classroom_ids": ["Choisissez des classes de l'année scolaire en cours."]}
            )
    for pk, assignment in current.items():
        if pk not in wanted and assignment.classroom.academic_year.is_active:
            remove_assignment(assignment, request)
    for classroom in added:
        add_assignment(classroom, teacher, request)
