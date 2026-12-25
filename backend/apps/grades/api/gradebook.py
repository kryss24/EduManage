"""Notes d'une classe pour une séquence, chargées en deux requêtes."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from decimal import Decimal

from apps.academics.models import Classroom, Sequence, Student, Subject
from apps.grades.calculations import mean, sequence_average
from apps.grades.frozen import with_frozen_rules
from apps.grades.models import Grade


def class_roster(classroom: Classroom) -> list[Student]:
    """Élèves actifs inscrits dans la classe, par ordre alphabétique."""
    return list(
        Student.objects.filter(is_active=True, enrollments__classroom=classroom).order_by(
            "last_name", "first_name", "id"
        )
    )


def entry_status(graded_count: int, total_students: int) -> str:
    if graded_count == 0:
        return "NOT_STARTED"
    return "COMPLETE" if graded_count >= total_students else "PARTIAL"


@dataclass
class Gradebook:
    """Élèves et notes de toutes les matières : la moyenne d'un élève en dépend."""

    students: list[Student]
    grades: dict  # {élève: {matière: Grade}}

    @classmethod
    def load(cls, classroom: Classroom, sequence: Sequence) -> Gradebook:
        grades = defaultdict(dict)
        rows = Grade.objects.filter(subject__classroom=classroom, sequence=sequence)
        for grade in with_frozen_rules(rows):
            grades[grade.student_id][grade.subject_id] = grade
        return cls(class_roster(classroom), grades)

    @classmethod
    def empty(cls, classroom: Classroom) -> Gradebook:
        """Année sans séquence : les élèves, sans note."""
        return cls(class_roster(classroom), defaultdict(dict))

    def grade(self, student_id, subject: Subject) -> Grade | None:
        return self.grades[student_id].get(subject.id)

    def student_average(self, student_id) -> Decimal | None:
        """Recalculée à chaque appel : jamais périmée après une écriture."""
        grades = self.grades[student_id].values()
        return sequence_average((grade.value, grade.coefficient) for grade in grades)

    def progress(self, subject: Subject) -> dict:
        """Avancement et moyenne de la classe dans une matière."""
        found = [self.grade(student.id, subject) for student in self.students]
        values = [grade.value for grade in found if grade is not None]
        return {
            "graded_count": len(values),
            "total_students": len(self.students),
            "entry_status": entry_status(len(values), len(self.students)),
            "class_average": mean(values),
            "average_is_provisional": True,
        }
