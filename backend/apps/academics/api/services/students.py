"""Élèves : création atomique, modification, suppression et photo."""

from __future__ import annotations

from django.db import transaction

from apps.academics.models import Student
from apps.academics.photo_storage import photo_storage
from apps.consents.photos import is_photo_refused
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.core.uploads import process_image
from apps.grades.models import Grade
from apps.tenants.models import School

from .enrollments import enroll, ensure_can_reactivate, lock_school
from .errors import AcademicConflictError
from .guardians import set_guardians
from .matricules import next_matricule


def _audit(request, action: str, student: Student, metadata: dict) -> None:
    record_audit(
        request,
        action=action,
        entity_type="Student",
        entity_id=student.id,
        metadata=metadata,
        school=student.school,
    )


@transaction.atomic
def create_student(school: School, data: dict, request) -> tuple[Student, list[str]]:
    """Crée l'élève, son inscription et ses tuteurs : tout ou rien.

    Renvoie l'élève et les avertissements (compte de tuteur non créé).
    """
    data = dict(data)
    guardians = data.pop("guardians")
    classroom = data.pop("classroom")
    school = lock_school(school)

    matricule = next_matricule(school, classroom.academic_year.start_date.year)
    student = Student.objects.create(school=school, matricule=matricule, **data)
    enroll(student, classroom)
    _, warnings = set_guardians(student, guardians, request)
    _audit(
        request,
        "create_student",
        student,
        {"matricule": matricule, "classroom": str(classroom.id), "guardians": len(guardians)},
    )
    return student, warnings


@transaction.atomic
def update_student(student: Student, data: dict, request) -> tuple[Student, list[str]]:
    """Modifie l'élève, sa classe et ses tuteurs : tout ou rien."""
    data = dict(data)
    guardians = data.pop("guardians", None)
    classroom = data.pop("classroom", None)
    school = lock_school(student.school)
    student = Student.objects.select_for_update().get(pk=student.pk)
    student.school = school

    # Valeurs personnelles : l'audit ne garde que le nom des champs.
    fields = sorted(key for key, value in data.items() if getattr(student, key) != value)
    metadata = {"fields": fields} if fields else {}
    if "is_active" in fields:
        metadata["is_active"] = {"old": student.is_active, "new": data["is_active"]}
        if data["is_active"]:
            ensure_can_reactivate(student, classroom)
    for field in fields:
        setattr(student, field, data[field])
    if fields:
        student.save()

    warnings = []
    if classroom is not None and (move := enroll(student, classroom)):
        metadata["classroom"] = move
    if guardians is not None:
        changes, warnings = set_guardians(student, guardians, request)
        if any(changes.values()):
            metadata["guardians"] = changes
    if metadata:
        _audit(request, "update_student", student, metadata)
    return student, warnings


@transaction.atomic
def delete_student(student: Student, request) -> None:
    """Supprime un élève créé par erreur ; un élève qui part se désactive."""
    lock_school(student.school)
    has_history = (
        Grade.objects.filter(student=student).exists()
        or student.payments.exists()
        or student.enrollments.filter(academic_year__is_archived=True).exists()
    )
    if has_history:
        raise AcademicConflictError(
            "Cet élève a déjà des notes, des paiements ou une scolarité archivée : désactivez-le "
            "plutôt que de le supprimer.",
            code="student_has_dependencies",
        )
    student_id = student.pk
    photo_storage.delete(student)
    student.student_guardians.all().delete()
    student.enrollments.all().delete()
    # Toute autre dépendance est protégée : 409, rien n'est supprimé.
    student.delete()
    student.pk = student_id
    _audit(request, "delete_student", student, {"matricule": student.matricule})


def save_photo(student: Student, upload, request) -> None:
    photo = process_image(upload, "photo")  # hors transaction : le décodage peut être long
    with transaction.atomic():
        # Verrou partagé avec la réponse d'un parent (`apps.consents`).
        Student.objects.select_for_update().get(pk=student.pk)
        if is_photo_refused(student):
            raise BusinessError(
                "Un parent de cet élève ne souhaite pas de photo.", code="photo_refused"
            )
        photo_storage.save(student, photo)
        _audit(request, "update_student_photo", student, {"sha256": photo.sha256})


@transaction.atomic
def delete_photo(student: Student, request) -> None:
    if photo_storage.delete(student):
        _audit(request, "delete_student_photo", student, {})
