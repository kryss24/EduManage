"""Relevé d'un mois pour les permanents : cours non faits, retards et retenue proposée."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field

from apps.academics.models import Teacher
from apps.academics.models.teaching import ContractType
from apps.checkins.models import CheckIn
from apps.finance.models import Payment, SalaryPayment

from .hours import hour_of
from .lessons import Evidence, Payroll, lessons_between, teacher_of, was_planned
from .models import Deduction, TeachingHour


@dataclass
class Statement:
    teacher: Teacher
    suggests: bool  # l'école propose des retenues
    planned_minutes: int = 0
    missed: list[TeachingHour] = field(default_factory=list)  # non enregistrées
    late: list[CheckIn] = field(default_factory=list)
    deduction: Deduction | None = None
    is_paid: bool = False

    @property
    def missed_minutes(self) -> int:
        return sum(hour.minutes for hour in self.missed)

    @property
    def late_minutes(self) -> int:
        return sum(row.late_minutes for row in self.late)

    @property
    def proposed(self) -> int:
        """Salaire ÷ heures prévues × heures non faites, au franc le plus proche."""
        salary = self.teacher.monthly_salary
        if not (self.suggests and salary and self.planned_minutes):
            return 0
        return (2 * salary * self.missed_minutes + self.planned_minutes) // (
            2 * self.planned_minutes
        )


def _permanents(payroll: Payroll, teacher: Teacher | None) -> list[Teacher]:
    rows = Teacher.objects.filter(
        school=payroll.school, contract_type=ContractType.PERMANENT, is_active=True
    )
    if teacher is not None:
        rows = rows.filter(pk=teacher.pk)
    return list(rows.order_by("last_name", "first_name", "pk"))


def _add_lessons(payroll: Payroll, statements: dict, teacher: Teacher | None) -> None:
    since = payroll.settings.check_in_since
    evidence = Evidence(payroll, payroll.month, payroll.last_day)
    for lesson in lessons_between(payroll, payroll.month, payroll.last_day, teacher):
        statement = statements.get(teacher_of(lesson).pk)
        if statement is None:
            continue
        hour = hour_of(payroll, lesson)
        statement.planned_minutes += hour.minutes
        if (
            lesson.date >= since
            and payroll.is_over(lesson)
            and was_planned(payroll, lesson)
            and evidence.is_school_day(lesson.date)
        ):
            hour.cause = evidence.arrival_problem(hour.teacher_id, hour)
            if hour.cause:
                statement.missed.append(hour)


def statements(payroll: Payroll, teacher: Teacher | None = None) -> list[Statement]:
    """Lu à chaque fois dans l'emploi du temps et le pointage ; seule la décision est gardée."""
    teachers = _permanents(payroll, teacher)
    if not payroll.is_active or not teachers:
        return []
    suggests = payroll.settings.suggest_deductions
    by_teacher = {item.pk: Statement(item, suggests) for item in teachers}
    _add_lessons(payroll, by_teacher, teacher)
    period = {"teacher__in": by_teacher, "date__range": (payroll.month, payroll.last_day)}
    late = defaultdict(list)
    for row in CheckIn.objects.filter(**period, late_minutes__gt=0):
        late[row.teacher_id].append(row)
    decided = Deduction.objects.filter(teacher__in=by_teacher, month=payroll.month)
    decisions = {row.teacher_id: row for row in decided}
    paid = set(
        SalaryPayment.objects.filter(
            teacher__in=by_teacher, month=payroll.month, status=Payment.Status.VALID
        ).values_list("teacher", flat=True)
    )
    for pk, statement in by_teacher.items():
        statement.late, statement.deduction = late[pk], decisions.get(pk)
        statement.is_paid = pk in paid
    return list(by_teacher.values())
