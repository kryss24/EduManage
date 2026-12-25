"""Grille de saisie : lecture et enregistrement groupé."""

from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from apps.academics.api.services.assignments import lock_open_year
from apps.academics.api.services.context import school_today
from apps.academics.models import Sequence, Subject
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.grades.calculations import MAX_GRADE, MIN_GRADE, GradingPolicy
from apps.grades.models import Grade
from apps.grades.workflow import grading_lock, workflow_status
from apps.tenants.models import School
from apps.tenants.school_settings import get_school_settings

from .access import get_gradable_subject, get_sequence
from .gradebook import Gradebook

NOT_ENROLLED = ("not_enrolled", "Cet élève n'est pas inscrit dans cette classe.")
DUPLICATE = ("duplicate_student", "Cet élève figure plusieurs fois dans la grille envoyée.")
NOT_A_NUMBER = ("invalid_value", "La note doit être un nombre.")
OUT_OF_RANGE = ("out_of_range", "La note doit être comprise entre 0 et 20.")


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


def _is_number(value) -> bool:
    """Un booléen est un `int` en Python, mais pas une note."""
    return isinstance(value, int | float) and not isinstance(value, bool)


def _step_error(step: Decimal) -> tuple[str, str]:
    label = f"{step.normalize():f}".replace(".", ",")
    return "invalid_step", f"La note doit être un multiple de {label}."


@dataclass
class _GridWriter:
    """Trie les lignes d'une grille, puis écrit les valides en trois requêtes au plus."""

    subject: Subject
    sequence: Sequence
    book: Gradebook
    policy: GradingPolicy
    user: object
    created: list[Grade] = field(default_factory=list)
    updated: list[Grade] = field(default_factory=list)
    deleted: list[Grade] = field(default_factory=list)

    def value_error(self, value, current: Grade | None) -> tuple[str, str] | None:
        if not _is_number(value):
            return NOT_A_NUMBER
        if not MIN_GRADE <= value <= MAX_GRADE:
            return OUT_OF_RANGE
        number = Decimal(str(value))
        # Une note enregistrée avant un changement de précision reste valide :
        # la grille entière est souvent renvoyée telle quelle.
        if current is not None and current.value == number:
            return None
        return None if self.policy.follows_step(number) else _step_error(self.policy.grade_step)

    def apply(self, student_id, value, now) -> None:
        current = self.book.grade(student_id, self.subject)
        if value is None:
            if current is not None:
                self.deleted.append(self.book.grades[student_id].pop(self.subject.id))
            return
        number = Decimal(str(value))
        if current is None:
            grade = Grade(
                school=self.subject.school,
                student_id=student_id,
                subject=self.subject,
                sequence=self.sequence,
                value=number,
                graded_on=school_today(self.subject.school),
                entered_by=self.user,
            )
            grade.coefficient = self.subject.coefficient
            self.book.grades[student_id][self.subject.id] = grade
            self.created.append(grade)
        elif current.value != number:
            current.value = number
            current.entered_by = self.user
            current.updated_at = now  # `bulk_update` ne le fait pas
            self.updated.append(current)

    def flush(self) -> None:
        # Sans `full_clean()` : l'inscription, l'année, l'école et les bornes ont
        # été vérifiées pour toute la grille, sous le verrou de l'année.
        Grade.objects.bulk_create(self.created)
        if self.updated:
            Grade.objects.bulk_update(self.updated, ["value", "entered_by", "updated_at"])
        if self.deleted:
            Grade.objects.filter(pk__in=[grade.pk for grade in self.deleted]).delete()

    def write(self, lines: list[dict]) -> list[dict]:
        enrolled = {student.id for student in self.book.students}
        occurrences = Counter(line["student"] for line in lines)
        now = timezone.now()
        errors = {}
        for position, line in enumerate(lines):
            student_id, value = line["student"], line["value"]
            if student_id not in enrolled:
                errors[position] = NOT_ENROLLED
            elif occurrences[student_id] > 1:
                errors[position] = DUPLICATE
            elif value is not None:
                current = self.book.grade(student_id, self.subject)
                error = self.value_error(value, current)
                if error:
                    errors[position] = error
            if position not in errors:
                self.apply(student_id, value, now)
        self.flush()
        return [
            self._error(line, *errors[position]) if position in errors else self._saved(line)
            for position, line in enumerate(lines)
        ]

    @staticmethod
    def _error(line: dict, code: str, message: str) -> dict:
        value = line["value"]
        # Un entier démesuré ne tient pas dans un nombre JSON décimal.
        shown = value if _is_number(value) and abs(value) < 1_000_000 else None
        return {
            "student": line["student"],
            "status": "error",
            "value": shown,
            "code": code,
            "error": message,
        }

    def _saved(self, line: dict) -> dict:
        grade = self.book.grade(line["student"], self.subject)
        return {
            "student": line["student"],
            "status": "saved",
            "value": grade and grade.value,
            "updated_at": grade and grade.updated_at,
            "average": self.book.student_average(line["student"]),
        }


@transaction.atomic
def save_grid(user, school: School, data: dict, request) -> dict:
    """Enregistre les lignes valides et décrit les autres.

    Chaque ligne est acceptée ou refusée seule ; une panne pendant l'écriture
    annule toute la grille, jamais une partie.
    """
    subject = get_gradable_subject(user, school, data["subject"])
    sequence = get_sequence(school, data["sequence"], subject.classroom.academic_year)
    lock_open_year(subject.classroom)
    # Relue sous le verrou : l'enseignant a pu être remplacé entre-temps.
    subject = get_gradable_subject(user, school, data["subject"])
    lock = grading_lock(subject.classroom, sequence)
    if lock is not None:
        raise BusinessError(lock[1], code=lock[0])

    subject.school = school
    book = Gradebook.load(subject.classroom, sequence)
    writer = _GridWriter(subject, sequence, book, school_policy(school), user)
    results = writer.write(data["grades"])
    saved = sum(result["status"] == "saved" for result in results)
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
            "errors": len(results) - saved,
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
