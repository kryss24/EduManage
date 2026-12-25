"""Notes d'une école de démonstration."""

from apps.academics.models import Enrollment, Subject
from apps.grades.models import Grade

from .context import DemoContext
from .data import random_grade_value


def _grade_slots(classrooms, sequences):
    """Toutes les combinaisons (matière, séquence, élève) à noter."""
    for classroom in classrooms:
        enrollments = Enrollment.objects.filter(classroom=classroom).select_related("student")
        students = [enrollment.student for enrollment in enrollments]
        subjects = Subject.objects.filter(classroom=classroom).select_related("teacher__user")
        for subject in subjects:
            if subject.teacher.user_id is None:
                continue
            for sequence in sequences:
                for student in students:
                    yield subject, sequence, student


def seed_grades(ctx: DemoContext, classrooms, sequences):
    existing = set(
        Grade.objects.filter(school=ctx.school).values_list(
            "student_id", "subject_id", "sequence_id"
        )
    )
    new_grades = []
    for subject, sequence, student in _grade_slots(classrooms, sequences):
        # `rng` est toujours consommé, même si la note existe déjà, pour que
        # l'état du générateur reste identique entre deux exécutions
        # (idempotence des données générées ensuite).
        value = random_grade_value(ctx.rng)
        if (student.pk, subject.pk, sequence.pk) in existing:
            continue
        new_grades.append(
            Grade(
                school=ctx.school,
                student=student,
                subject=subject,
                sequence=sequence,
                value=value,
                entered_by=subject.teacher.user,
            )
        )
    Grade.objects.bulk_create(new_grades)
    ctx.summary["grades"] += len(new_grades)
