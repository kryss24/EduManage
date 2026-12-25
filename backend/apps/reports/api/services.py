"""Choix du document à produire, droits sur les exports et audit."""

from __future__ import annotations

from rest_framework.exceptions import NotFound

from apps.academics.models import Classroom, Enrollment, Sequence, Student
from apps.accounts.models import User
from apps.accounts.scoping import classrooms_visible_to, students_visible_to
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.grades.models import WorkflowStatus
from apps.grades.workflow import workflow_status
from apps.reports.documents import (
    get_letterhead,
    preview_report_card_pdf,
    published_cards,
    published_report_card_pdf,
)
from apps.reports.exports import request_export, visible_exports
from apps.reports.models import ExportJob
from apps.tenants.models import School


def _not_published() -> BusinessError:
    return BusinessError(
        "Les résultats de cette séquence ne sont pas encore publiés.",
        code="sequence_not_published",
    )


def get_student(user: User, school: School, student_id) -> Student:
    student = students_visible_to(user, school).filter(pk=student_id).first()
    if student is None:
        raise NotFound("Élève introuvable.")
    return student


def _classroom_of(user: User, school: School, student: Student, sequence: Sequence) -> Classroom:
    """Classe de l'élève l'année de la séquence, si l'utilisateur y a accès."""
    enrollment = (
        Enrollment.objects.filter(
            student=student,
            classroom__in=classrooms_visible_to(user, school),
            classroom__academic_year=sequence.academic_year_id,
        )
        .select_related("classroom__academic_year", "classroom__school")
        .first()
    )
    if enrollment is None:
        raise NotFound("Cet élève n'a pas de bulletin pour cette séquence.")
    return enrollment.classroom


def report_card_document(
    user: User, school: School, student: Student, sequence: Sequence, preview: bool
) -> tuple[bytes, bool]:
    """`(PDF, officiel)`. Une fois publié, le bulletin figé remplace toujours l'aperçu."""
    cards = published_cards().filter(
        student=student, sequence=sequence, classroom__in=classrooms_visible_to(user, school)
    )
    if (card := cards.first()) is not None:
        return published_report_card_pdf(card, get_letterhead(school)), True
    classroom = _classroom_of(user, school, student, sequence)
    if workflow_status(classroom, sequence) == WorkflowStatus.PUBLISHED:
        # Arrivé dans la classe après la publication.
        raise NotFound("Cet élève n'a pas de bulletin pour cette séquence.")
    if not preview:
        raise _not_published()
    return preview_report_card_pdf(student, classroom, sequence), False


def start_export(classroom: Classroom, sequence: Sequence, request) -> ExportJob:
    if workflow_status(classroom, sequence) != WorkflowStatus.PUBLISHED:
        raise _not_published()
    job, created = request_export(request.user, classroom, sequence)
    if created:
        audit_export(request, "export_report_cards", job)
    return job


def get_export(user: User, school: School, job_id) -> ExportJob:
    """L'auteur, tant qu'il a accès à la classe, et la direction ; 404 pour les autres."""
    jobs = visible_exports(school).filter(
        pk=job_id, classroom__in=classrooms_visible_to(user, school)
    )
    if user.role == User.Role.TEACHER:
        jobs = jobs.filter(created_by=user)
    job = jobs.first()
    if job is None:
        raise NotFound("Export introuvable ou expiré.")
    return job


def audit_export(request, action: str, job: ExportJob) -> None:
    record_audit(
        request,
        action=action,
        entity_type="ExportJob",
        entity_id=job.id,
        metadata={
            "classroom": str(job.classroom_id),
            "sequence": job.sequence.number,
            "report_cards": job.total_students,
        },
        school=job.school,
    )
