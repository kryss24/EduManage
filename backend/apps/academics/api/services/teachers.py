"""Enseignants : fiche, classes, compte et suppression protégée."""

from __future__ import annotations

from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.academics.models import Teacher
from apps.accounts.api.services import update_school_user
from apps.accounts.models import User
from apps.core.audit import record_audit
from apps.grades.models import Grade
from apps.tenants.models import School

from .accounts import account_for
from .assignments import INACTIVE_TEACHER, sync_assignments
from .enrollments import lock_school
from .errors import AcademicConflictError


def _audit(request, action: str, teacher: Teacher, metadata: dict) -> None:
    record_audit(
        request,
        action=action,
        entity_type="Teacher",
        entity_id=teacher.id,
        metadata=metadata,
        school=teacher.school,
    )


def _check_email_free(school: School, email: str, teacher: Teacher | None = None) -> None:
    others = Teacher.objects.for_school(school).filter(email__iexact=email)
    if teacher is not None:
        others = others.exclude(pk=teacher.pk)
    if email and others.exists():
        raise ValidationError(
            {"email": ["Un enseignant de cette école a déjà cette adresse e-mail."]}
        )


def _create_account(teacher: Teacher, request) -> None:
    if teacher.user_id:
        return
    if not teacher.is_active:
        raise ValidationError({"create_account": [INACTIVE_TEACHER]})
    if not teacher.email:
        raise ValidationError(
            {"email": ["Une adresse e-mail est nécessaire à la création du compte."]}
        )
    teacher.user = account_for(teacher, User.Role.TEACHER, request)
    teacher.save()


def _deactivate_account(teacher: Teacher, request) -> None:
    """Coupe l'accès à l'application : jamais implicite, toujours demandé."""
    if teacher.is_active:
        raise ValidationError(
            {"deactivate_account": ["Désactivez aussi l'enseignant pour couper son compte."]}
        )
    if teacher.user_id:
        update_school_user(
            teacher.user, {"is_active": False}, request, teacher.school, User.Role.TEACHER
        )


@transaction.atomic
def create_teacher(school: School, data: dict, request) -> Teacher:
    """Crée la fiche, ses affectations et son compte : tout ou rien."""
    data = dict(data)
    classrooms = data.pop("classroom_ids", [])
    create_account = data.pop("create_account", False)
    data.pop("deactivate_account", None)
    school = lock_school(school)

    _check_email_free(school, data["email"])
    teacher = Teacher.objects.create(school=school, **data)
    _audit(request, "create_teacher", teacher, {"section": teacher.language_section})
    sync_assignments(teacher, classrooms, request)
    if create_account:
        _create_account(teacher, request)
    return teacher


@transaction.atomic
def update_teacher(teacher: Teacher, data: dict, request) -> Teacher:
    """Modifie la fiche, ses classes et son compte : tout ou rien."""
    data = dict(data)
    classrooms = data.pop("classroom_ids", None)
    create_account = data.pop("create_account", False)
    deactivate_account = data.pop("deactivate_account", False)
    school = lock_school(teacher.school)
    teacher = Teacher.objects.get(pk=teacher.pk)
    teacher.school = school

    fields = sorted(key for key, value in data.items() if getattr(teacher, key) != value)
    if "email" in fields:
        _check_email_free(school, data["email"], teacher)
    if "language_section" in fields and (
        teacher.classroom_teachers.exists() or teacher.subjects.exists()
    ):
        raise AcademicConflictError(
            "Cet enseignant a déjà des classes ou des matières : sa section ne peut plus changer.",
            code="teacher_has_assignments",
        )
    if fields:
        # Coordonnées et salaire : l'audit ne garde que le nom des champs.
        metadata = {"fields": fields}
        if "is_active" in fields:
            metadata["is_active"] = {"old": teacher.is_active, "new": data["is_active"]}
        for field in fields:
            setattr(teacher, field, data[field])
        teacher.save()
        _audit(request, "update_teacher", teacher, metadata)

    if classrooms is not None:
        sync_assignments(teacher, classrooms, request)
    if create_account:
        _create_account(teacher, request)
    if deactivate_account:
        _deactivate_account(teacher, request)
    return teacher


@transaction.atomic
def delete_teacher(teacher: Teacher, request) -> None:
    """Supprime une fiche créée par erreur ; un enseignant qui part se désactive."""
    lock_school(teacher.school)
    has_dependencies = (
        teacher.classroom_teachers.exists()
        or teacher.subjects.exists()
        or teacher.check_ins.exists()
        or teacher.salary_payments.exists()
        or (
            teacher.user_id
            # Les notes saisies dans une autre école ne regardent pas celle-ci.
            and Grade.objects.for_school(teacher.school).filter(entered_by=teacher.user_id).exists()
        )
    )
    if has_dependencies:
        raise AcademicConflictError(
            "Cet enseignant a des classes, des matières, des notes ou des salaires versés : "
            "désactivez-le plutôt que de le supprimer.",
            code="teacher_has_dependencies",
        )
    teacher_id = teacher.pk
    teacher.delete()
    teacher.pk = teacher_id
    _audit(request, "delete_teacher", teacher, {})
