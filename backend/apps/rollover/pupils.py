"""Qui passe, qui redouble, qui part : la règle de l'école, puis les choix de la direction."""

from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass
from decimal import Decimal

from apps.academics.models import Classroom, Enrollment, Level
from apps.finance.api.payment_queries import student_accounts
from apps.grades.calculations import annual_average
from apps.grades.models import ReportCard

from .models import Outcome, YearPlan

SEQUENCES = 6


@dataclass
class Target:
    """Classe de l'année suivante, déjà créée ou non."""

    key: str
    name: str
    level: str
    capacity: int | None
    source: str | None = None


@dataclass
class Pupil:
    enrollment: Enrollment
    average: Decimal | None
    sequences_count: int
    debt: int
    outcome: str = Outcome.UNDECIDED
    target: str = ""
    reason: str = ""
    is_custom: bool = False
    is_enrolled: bool = False  # déjà inscrit dans l'année créée

    @property
    def student(self):
        return self.enrollment.student

    @property
    def classroom(self):
        return self.enrollment.classroom

    @property
    def is_complete(self) -> bool:
        return self.sequences_count == SEQUENCES


def targets_of(plan: YearPlan) -> list[Target]:
    """Classes prévues par l'assistant, ou classes réelles de l'année créée."""
    answers = plan.answers
    if plan.year_id is None:
        if not answers["keep_classes"]:
            return []
        return [
            Target(c["key"], c["name"], str(c["level"]), c["capacity"], c["source"])
            for c in answers["classes"]
            if c["kept"]
        ]
    sources = answers.get("created", {})
    classrooms = Classroom.objects.filter(academic_year=plan.year).order_by("level__order", "name")
    return [
        Target(str(c.id), c.name, str(c.level_id), c.capacity, sources.get(str(c.id)))
        for c in classrooms
    ]


def group_of(name: str, level: str) -> str:
    """« CM2 A » au niveau CM2 : groupe « A »."""
    name, level = name.strip().lower(), level.strip().lower()
    return name.removeprefix(level).strip(" -_") if name.startswith(level) else name


class Placement:
    """Choisit la classe suivante de chaque élève."""

    def __init__(self, plan: YearPlan):
        self.spread = plan.answers["spread"]
        levels = list(Level.objects.filter(school=plan.school_id).order_by("order"))
        self.names = {str(level.id): level.name for level in levels}
        self.next_level = {
            str(level.id): str(following.id)
            for level, following in zip(levels, levels[1:], strict=False)
        }
        self.by_level = defaultdict(list)
        self.by_source = {}
        for target in targets_of(plan):
            self.by_level[target.level].append(target)
            if target.source:
                self.by_source[str(target.source)] = target
        self.taken = Counter()
        self.sources = Counter(
            Classroom.objects.filter(academic_year=plan.source_year_id).values_list(
                "level_id", flat=True
            )
        )

    def is_last_level(self, classroom: Classroom) -> bool:
        return str(classroom.level_id) not in self.next_level

    def same_class(self, classroom: Classroom) -> str:
        target = self.by_source.get(str(classroom.id))
        return target.key if target else ""

    def next_class(self, classroom: Classroom) -> str:
        """Vide : la direction doit choisir la classe."""
        level = self.next_level.get(str(classroom.level_id), "")
        choices = self.by_level[level]
        if not choices:
            return ""
        if self.spread == "BALANCE":
            return min(choices, key=lambda target: self.taken[target.key]).key
        if len(choices) == 1 and self.sources[classroom.level_id] == 1:
            return choices[0].key
        if self.spread == "MANUAL":
            return ""
        group = group_of(classroom.name, classroom.level.name)
        same = [t for t in choices if group_of(t.name, self.names[level]) == group]
        return same[0].key if same else ""


def _averages(plan: YearPlan) -> dict:
    cards = ReportCard.objects.filter(sequence__academic_year=plan.source_year_id)
    averages = defaultdict(list)
    for student_id, average in cards.values_list("student_id", "average"):
        averages[student_id].append(average)
    return averages


def _propose(pupil: Pupil, answers: dict, placement: Placement) -> None:
    """Applique les règles de l'étape 5 ; reste « à décider » dans le doute."""
    if not pupil.is_complete or (pupil.debt and answers["unpaid"] == "HOLD"):
        return
    if pupil.average < Decimal(str(answers["pass_average"])):
        if answers["below"] == "REPEAT":
            target = placement.same_class(pupil.classroom)
            pupil.outcome = Outcome.REPEATS if target else Outcome.UNDECIDED
            pupil.target = target
        return
    if placement.is_last_level(pupil.classroom):
        if answers["last_level"] == "LEAVE":
            pupil.outcome = Outcome.LEAVES
        return
    pupil.target = placement.next_class(pupil.classroom)
    pupil.outcome = Outcome.ADMITTED if pupil.target else Outcome.UNDECIDED


def pupils_of(plan: YearPlan) -> list[Pupil]:
    """Élèves actifs de l'année de départ, par classe puis par nom."""
    year = plan.source_year
    enrollments = (
        Enrollment.objects.filter(academic_year=year, student__is_active=True)
        .select_related("student", "classroom__level")
        .order_by(
            "classroom__level__order",
            "classroom__name",
            "student__last_name",
            "student__first_name",
            "student_id",
        )
    )
    debts = {a.student.id: a.total_remaining for a in student_accounts(plan.school, year)}
    averages = _averages(plan)
    decisions = {item.student_id: item for item in plan.decisions.all()}
    enrolled = {}
    if plan.year_id:
        rows = Enrollment.objects.filter(academic_year=plan.year)
        enrolled = {
            student: str(room) for student, room in rows.values_list("student", "classroom")
        }
    placement = Placement(plan)
    known = {target.key for group in placement.by_level.values() for target in group}
    pupils = []
    for enrollment in enrollments:
        cards = averages.get(enrollment.student_id, [])
        pupil = Pupil(
            enrollment=enrollment,
            average=annual_average(cards),
            sequences_count=len(cards),
            debt=debts.get(enrollment.student_id, 0),
        )
        decision = decisions.get(enrollment.student_id)
        if decision is not None:
            _use_decision(pupil, decision, known)
        else:
            _propose(pupil, plan.answers, placement)
        if enrollment.student_id in enrolled:
            _use_enrollment(pupil, enrolled[enrollment.student_id], placement)
        if pupil.target:
            placement.taken[pupil.target] += 1
        pupils.append(pupil)
    return pupils


def _use_decision(pupil: Pupil, decision, known: set[str]) -> None:
    pupil.is_custom = True
    pupil.outcome, pupil.reason = decision.outcome, decision.reason
    pupil.target = decision.target
    # Classe retirée depuis : la décision n'a plus de sens.
    if pupil.target and pupil.target not in known:
        pupil.outcome, pupil.target = Outcome.UNDECIDED, ""


def _use_enrollment(pupil: Pupil, classroom_id: str, placement: Placement) -> None:
    """Déjà inscrit, par l'assistant ou à la main : la classe réelle fait foi."""
    pupil.is_enrolled, pupil.target = True, classroom_id
    stays = any(t.key == classroom_id for t in placement.by_level[str(pupil.classroom.level_id)])
    pupil.outcome = Outcome.REPEATS if stays else Outcome.ADMITTED


def count_outcomes(pupils: list[Pupil]) -> dict:
    counts = Counter(pupil.outcome for pupil in pupils)
    return {
        "admitted": counts[Outcome.ADMITTED],
        "repeats": counts[Outcome.REPEATS],
        "leaves": counts[Outcome.LEAVES],
        "undecided": counts[Outcome.UNDECIDED],
    }


def overfull(plan: YearPlan, pupils: list[Pupil]) -> list[tuple[Target, int]]:
    """Classes trop petites pour les élèves à y inscrire, avec leur effectif."""
    coming = Counter(p.target for p in pupils if p.target and not p.is_enrolled)
    taken = Counter(coming)
    if plan.year_id:
        rooms = Enrollment.objects.filter(academic_year=plan.year, student__is_active=True)
        taken.update(str(pk) for pk in rooms.values_list("classroom", flat=True))
    return [
        (target, taken[target.key])
        for target in targets_of(plan)
        if target.capacity is not None
        and coming[target.key]
        and taken[target.key] > target.capacity
    ]
