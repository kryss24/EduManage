"""Tri et écriture des lignes d'une grille de notes."""

from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field
from decimal import Decimal

from django.utils import timezone

from apps.academics.api.services.context import school_today
from apps.academics.models import Sequence, Subject
from apps.grades.calculations import MAX_GRADE, MIN_GRADE, GradingPolicy
from apps.grades.models import Grade
from apps.grades.workflow import SEQUENCE_LOCKED

from .gradebook import Gradebook

NEWER_VALUE = "newer_value"
NOT_ENROLLED = ("not_enrolled", "Cet élève n'est pas inscrit dans cette classe.")
DUPLICATE = ("duplicate_student", "Cet élève figure plusieurs fois dans la grille envoyée.")
NOT_A_NUMBER = ("invalid_value", "La note doit être un nombre.")
OUT_OF_RANGE = ("out_of_range", "La note doit être comprise entre 0 et 20.")


def _is_number(value) -> bool:
    """Un booléen est un `int` en Python, mais pas une note."""
    return isinstance(value, int | float) and not isinstance(value, bool)


def _shown(value) -> float | None:
    """Un entier démesuré ne tient pas dans un nombre JSON décimal."""
    return value if _is_number(value) and abs(value) < 1_000_000 else None


def _step_error(step: Decimal) -> tuple[str, str]:
    label = f"{step.normalize():f}".replace(".", ",")
    return "invalid_step", f"La note doit être un multiple de {label}."


@dataclass
class GridWriter:
    """Trie les lignes d'une grille, puis écrit les valides en trois requêtes au plus."""

    subject: Subject
    sequence: Sequence
    book: Gradebook
    policy: GradingPolicy
    user: object
    detect_conflicts: bool = False
    locked: bool = False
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

    def conflict(self, line: dict) -> str | None:
        """Pourquoi la note du serveur doit être gardée, jusqu'au choix de l'enseignant."""
        if not self.detect_conflicts:
            return None
        if self.locked:
            return SEQUENCE_LOCKED
        current = self.book.grade(line["student"], self.subject)
        if (current and current.updated_at) == line.get("base_updated_at"):
            return None
        value = line["value"]
        if current is None:
            return None if value is None else NEWER_VALUE
        # La même note des deux côtés : rien à départager.
        same = _is_number(value) and Decimal(str(value)) == current.value
        return None if same else NEWER_VALUE

    def write(self, lines: list[dict]) -> list[dict]:
        enrolled = {student.id for student in self.book.students}
        occurrences = Counter(line["student"] for line in lines)
        now = timezone.now()
        refused = {}
        for position, line in enumerate(lines):
            result = self._refusal(line, enrolled, occurrences)
            if result is None:
                self.apply(line["student"], line["value"], now)
            else:
                refused[position] = result
        self.flush()
        return [
            refused[position] if position in refused else self._saved(line)
            for position, line in enumerate(lines)
        ]

    def _refusal(self, line: dict, enrolled: set, occurrences: Counter) -> dict | None:
        student_id, value = line["student"], line["value"]
        if student_id not in enrolled:
            return self._error(line, *NOT_ENROLLED)
        if occurrences[student_id] > 1:
            return self._error(line, *DUPLICATE)
        code = self.conflict(line)
        if code is not None:
            return self._conflict(line, code)
        if value is None:
            return None
        error = self.value_error(value, self.book.grade(student_id, self.subject))
        return error and self._error(line, *error)

    def _conflict(self, line: dict, code: str) -> dict:
        current = self.book.grade(line["student"], self.subject)
        return {
            "student": line["student"],
            "status": "conflict",
            "value": _shown(line["value"]),
            "code": code,
            "server_value": current and current.value,
            "server_updated_at": current and current.updated_at,
        }

    @staticmethod
    def _error(line: dict, code: str, message: str) -> dict:
        return {
            "student": line["student"],
            "status": "error",
            "value": _shown(line["value"]),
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
