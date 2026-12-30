"""Matières d'une classe : création, ajout groupé, modification, suppression."""

from __future__ import annotations

from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.academics.models import Classroom, ClassroomTeacher, Subject, Teacher
from apps.core.audit import record_audit
from apps.grades.models import Grade
from apps.scheduling.occupancy import give_lessons_to

from .assignments import INACTIVE_TEACHER, lock_open_year
from .enrollments import lock_school
from .errors import AcademicConflictError


def _audit(request, action: str, subject: Subject, metadata: dict) -> None:
    record_audit(
        request,
        action=action,
        entity_type="Subject",
        entity_id=subject.id,
        metadata=metadata,
        school=subject.school,
    )


def _check_teacher(classroom: Classroom, teacher: Teacher) -> None:
    if not ClassroomTeacher.objects.filter(classroom=classroom, teacher=teacher).exists():
        raise ValidationError({"teacher": ["L'enseignant doit être affecté à cette classe."]})
    if not teacher.is_active:
        raise ValidationError({"teacher": [INACTIVE_TEACHER]})


def _check_name_free(classroom: Classroom, name: str, subject: Subject | None = None) -> None:
    same_name = Subject.objects.filter(classroom=classroom, name__iexact=name)
    if subject is not None:
        same_name = same_name.exclude(pk=subject.pk)
    if same_name.exists():
        raise AcademicConflictError(
            f"La matière « {name} » existe déjà dans cette classe.", code="subject_already_exists"
        )


def _add_subject(classroom: Classroom, data: dict, request) -> Subject:
    _check_teacher(classroom, data["teacher"])
    _check_name_free(classroom, data["name"])
    subject = Subject.objects.create(school=classroom.school, classroom=classroom, **data)
    metadata = {"classroom": str(classroom.id), "name": subject.name}
    _audit(request, "create_subject", subject, {**metadata, "coefficient": subject.coefficient})
    return subject


@transaction.atomic
def create_subject(classroom: Classroom, data: dict, request) -> Subject:
    lock_school(classroom.school)
    lock_open_year(classroom)
    return _add_subject(classroom, data, request)


@transaction.atomic
def create_subjects(classroom: Classroom, items: list[dict], request) -> list[Subject]:
    """Ajoute toutes les matières ou aucune ; l'erreur nomme la ligne fautive."""
    lock_school(classroom.school)
    lock_open_year(classroom)
    created = []
    for number, item in enumerate(items, start=1):
        try:
            created.append(_add_subject(classroom, item, request))
        except AcademicConflictError as exc:
            raise AcademicConflictError(
                f"Ligne {number} : {exc.detail['detail']}", code=exc.detail["code"]
            ) from exc
        except ValidationError as exc:
            messages = [message for errors in exc.detail.values() for message in errors]
            raise ValidationError({"items": [f"Ligne {number} : {m}" for m in messages]}) from exc
    return created


@transaction.atomic
def update_subject(subject: Subject, data: dict, request) -> Subject:
    lock_school(subject.school)
    subject = Subject.objects.select_related("classroom", "teacher").get(pk=subject.pk)
    lock_open_year(subject.classroom)
    changes = {key: value for key, value in data.items() if getattr(subject, key) != value}
    if not changes:
        return subject
    if "teacher" in changes:
        _check_teacher(subject.classroom, changes["teacher"])
    if "name" in changes:
        _check_name_free(subject.classroom, changes["name"], subject)

    # Un coefficient change les moyennes : l'audit garde l'ancienne valeur.
    metadata = {}
    for field, value in changes.items():
        old = getattr(subject, field)
        if field == "teacher":
            metadata[field] = {"old": str(old.id), "new": str(value.id)}
        else:
            metadata[field] = {"old": old, "new": value}
        setattr(subject, field, value)
    subject.save()
    if "teacher" in changes:
        give_lessons_to([subject], subject.teacher)
    _audit(request, "update_subject", subject, metadata)
    return subject


@transaction.atomic
def delete_subject(subject: Subject, request) -> None:
    lock_school(subject.school)
    lock_open_year(subject.classroom)
    if Grade.objects.filter(subject=subject).exists():
        raise AcademicConflictError(
            "Impossible de supprimer cette matière : des notes y sont déjà saisies.",
            code="subject_has_grades",
        )
    if subject.timetable_entries.exists():
        raise AcademicConflictError(
            "Cette matière est dans l'emploi du temps : retirez d'abord ses cours.",
            code="subject_has_lessons",
        )
    subject_id = subject.pk
    subject.delete()
    subject.pk = subject_id
    metadata = {"classroom": str(subject.classroom_id), "name": subject.name}
    _audit(request, "delete_subject", subject, metadata)
