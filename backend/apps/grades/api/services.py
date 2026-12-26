"""Grille de saisie : lecture et enregistrement groupé."""

from __future__ import annotations

from django.db import transaction

from apps.academics.api.services.assignments import lock_open_year
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.grades.calculations import GradingPolicy
from apps.grades.workflow import SEQUENCE_LOCKED, grading_lock, workflow_status
from apps.tenants.models import School
from apps.tenants.school_settings import get_school_settings

from .access import get_gradable_subject, get_sequence
from .gradebook import Gradebook
from .grid_writer import GridWriter


def school_policy(school: School) -> GradingPolicy:
    return GradingPolicy.from_settings(get_school_settings(school))


def read_grid(user, school: School, subject_id, sequence_id) -> dict:
    subject = get_gradable_subject(user, school, subject_id)
    classroom = subject.classroom
    sequence = get_sequence(school, sequence_id, classroom.academic_year)
    book = Gradebook.load(classroom, sequence)
    status = workflow_status(classroom, sequence)
    lock = grading_lock(classroom, sequence, status)
    rows = []
    for student in book.students:
        grade = book.grade(student.id, subject)
        rows.append(
            {
                "student": student.id,
                "matricule": student.matricule,
                "first_name": student.first_name,
                "last_name": student.last_name,
                "value": grade and grade.value,
                "updated_at": grade and grade.updated_at,
                "average": book.student_average(student.id),
            }
        )
    return {
        "subject": subject,
        "sequence": sequence,
        "is_year_archived": classroom.academic_year.is_archived,
        "can_edit": lock is None,
        "lock_reason": lock and lock[1],
        "workflow_status": status,
        "grade_step": school_policy(school).grade_step,
        **book.progress(subject),
        "rows": rows,
    }


@transaction.atomic
def save_grid(user, school: School, data: dict, request) -> dict:
    """Enregistre les lignes valides et décrit les autres.

    Chaque ligne est acceptée ou refusée seule ; une panne pendant l'écriture
    annule toute la grille, jamais une partie. Avec `detect_conflicts`, une note
    changée entre-temps ou une séquence verrouillée est signalée par ligne.
    """
    subject = get_gradable_subject(user, school, data["subject"])
    sequence = get_sequence(school, data["sequence"], subject.classroom.academic_year)
    lock_open_year(subject.classroom)
    # Relue sous le verrou : l'enseignant a pu être remplacé entre-temps.
    subject = get_gradable_subject(user, school, data["subject"])
    lock = grading_lock(subject.classroom, sequence)
    detect_conflicts = data["detect_conflicts"]
    if lock is not None and not (detect_conflicts and lock[0] == SEQUENCE_LOCKED):
        raise BusinessError(lock[1], code=lock[0])

    subject.school = school
    book = Gradebook.load(subject.classroom, sequence)
    writer = GridWriter(
        subject,
        sequence,
        book,
        school_policy(school),
        user,
        detect_conflicts=detect_conflicts,
        locked=lock is not None,
    )
    results = writer.write(data["grades"])
    saved = sum(result["status"] == "saved" for result in results)
    conflicts = sum(result["status"] == "conflict" for result in results)
    # Un lot arrivé trop tard n'a rien enregistré : il n'est pas une saisie.
    if lock is None:
        record_audit(
            request,
            action="save_grades",
            entity_type="Subject",
            entity_id=subject.id,
            metadata={
                "sequence": str(sequence.id),
                "created": len(writer.created),
                "updated": len(writer.updated),
                "deleted": len(writer.deleted),
                "errors": len(results) - saved - conflicts,
                "conflicts": conflicts,
            },
            school=school,
        )
    return {
        "subject": subject.id,
        "sequence": sequence.id,
        "saved_count": saved,
        "error_count": len(results) - saved,
        **book.progress(subject),
        "results": results,
    }
