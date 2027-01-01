"""Crée l'année préparée, en une fois : tout ou rien."""

from __future__ import annotations

from django.db import transaction

from apps.academics.api.services.assignments import add_assignment
from apps.academics.api.services.enrollments import lock_school
from apps.academics.api.services.sequences import generate_sequences_for_year
from apps.academics.api.services.years import activate_academic_year
from apps.academics.models import AcademicYear, Classroom, Enrollment, Teacher
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.finance.api.services import set_fee_config
from apps.tenants.plans import ensure_quota

from .blockers import blockers, crowded, parsed
from .copying import Copier, source_subjects
from .fees import schedules
from .models import Outcome, PupilDecision, VacantPost, YearPlan
from .pupils import count_outcomes, pupils_of

PLACED = (Outcome.ADMITTED, Outcome.REPEATS)


def lock_plan(plan: YearPlan) -> YearPlan:
    """Le verrou de l'école met en file toutes les écritures de l'assistant."""
    lock_school(plan.school)
    return (
        YearPlan.objects.select_for_update(of=("self",))
        .select_related("school", "source_year", "year")
        .get(pk=plan.pk)
    )


def _create_classes(plan: YearPlan, year: AcademicYear) -> dict[str, Classroom]:
    answers = plan.answers
    if not answers["keep_classes"]:
        return {}
    honor = dict(
        Classroom.objects.filter(academic_year=plan.source_year).values_list(
            "pk", "honor_roll_min_average"
        )
    )
    honor = {str(key): value for key, value in honor.items()}
    return {
        item["key"]: Classroom.objects.create(
            school=plan.school,
            academic_year=year,
            level_id=item["level"],
            name=item["name"].strip(),
            capacity=item["capacity"],
            honor_roll_min_average=honor.get(item["source"]),
        )
        for item in answers["classes"]
        if item["kept"]
    }


def _fill_classes(plan: YearPlan, classes: dict, copier: Copier, request) -> None:
    """Affecte les enseignants, recopie leurs matières et leurs cours ; le reste attend."""
    answers = plan.answers
    sources = {item["key"]: item["source"] for item in answers["classes"]}
    teachers = {str(t.pk): t for t in Teacher.objects.filter(school=plan.school, is_active=True)}
    for post in answers["posts"]:
        classroom, section = classes.get(post["classroom"]), post["section"]
        if classroom is None:
            continue
        teacher = teachers.get(str(post["teacher"])) if answers["keep_teachers"] else None
        if teacher is not None and teacher.language_section != section:
            teacher = None
        if teacher is not None:
            add_assignment(classroom, teacher, request)
        source = sources[post["classroom"]]
        if source is None or not answers["keep_subjects"]:
            continue
        if teacher is not None:
            copier.fill(classroom, source, section, teacher, answers["keep_timetable"])
        elif source_subjects(source, section).exists():
            VacantPost.objects.create(
                school=plan.school,
                classroom=classroom,
                source_id=source,
                section=section,
                with_lessons=answers["keep_timetable"],
            )


def _link_decisions(plan: YearPlan, year: AcademicYear, classes: dict) -> None:
    """Les choix visaient des classes à venir : ils visent maintenant les vraies."""
    sources = {item["key"]: item["source"] for item in plan.answers["classes"]}
    for decision in plan.decisions.exclude(target=""):
        classroom = classes.get(decision.target)
        decision.target = str(classroom.pk) if classroom else ""
        if classroom is None:
            decision.outcome = Outcome.UNDECIDED
        decision.save()
    plan.year = year
    plan.answers["created"] = {str(c.pk): sources[key] for key, c in classes.items()}
    plan.save()


def enroll_pupils(plan: YearPlan, request) -> dict:
    """Réinscrit les élèves décidés ; les autres attendent. À appeler sous verrou."""
    pupils = pupils_of(plan)
    if messages := crowded(plan, pupils):
        raise BusinessError(" ".join(messages), code="classroom_full")
    waiting = [p for p in pupils if p.outcome in PLACED and p.target and not p.is_enrolled]
    if waiting:
        ensure_quota(plan.school, "students", academic_year=plan.year, adding=len(waiting))
    Enrollment.objects.bulk_create(
        Enrollment(
            school=plan.school,
            student=pupil.student,
            classroom_id=pupil.target,
            academic_year=plan.year,
        )
        for pupil in waiting
    )
    decided = [*waiting, *(p for p in pupils if p.outcome == Outcome.LEAVES)]
    PupilDecision.objects.bulk_create(
        (
            PupilDecision(
                school=plan.school,
                plan=plan,
                student=pupil.student,
                outcome=pupil.outcome,
                target=pupil.target,
                reason=pupil.reason,
            )
            for pupil in decided
            if not pupil.is_custom
        ),
    )
    counts = count_outcomes(pupils)
    record_audit(
        request,
        action="enroll_next_year",
        entity_type="AcademicYear",
        entity_id=plan.year_id,
        metadata={"enrolled": len(waiting), **counts},
        school=plan.school,
    )
    return {"enrolled": len(waiting), **counts}


@transaction.atomic
def create_year(plan: YearPlan, request) -> YearPlan:
    plan = lock_plan(plan)
    if plan.year_id:
        raise BusinessError("Cette année est déjà créée.", code="year_already_created")
    answers = plan.answers
    found = blockers(plan, pupils_of(plan))
    if found:
        raise BusinessError(found[0]["message"], code="plan_not_ready", blockers=found)
    year = parsed(answers)
    year.school = plan.school
    year.save()
    if answers["keep_sequences"]:
        generate_sequences_for_year(year, answers["sequences"], request)
    fees = schedules(plan)
    classes = _create_classes(plan, year)
    copier = Copier(year)
    _fill_classes(plan, classes, copier, request)
    for key, item in fees.items():
        set_fee_config(classes[key], item, request)
    if not answers["keep_debts"]:
        plan.source_year.debts_waived = True
        plan.source_year.save()
    _link_decisions(plan, year, classes)
    record_audit(
        request,
        action="create_next_year",
        entity_type="AcademicYear",
        entity_id=year.pk,
        metadata={"label": year.label, "classes": len(classes), "skipped": copier.skipped},
        school=plan.school,
    )
    if answers["promotion"] == "NOW":
        enroll_pupils(plan, request)
    if answers["activate"]:
        plan.year = activate_academic_year(year, request)
    plan.skipped_lessons = copier.skipped
    return plan


@transaction.atomic
def enroll_later(plan: YearPlan, request) -> dict:
    plan = lock_plan(plan)
    if plan.year_id is None:
        raise BusinessError("Créez d'abord l'année.", code="year_not_created")
    if plan.year.is_archived:
        raise BusinessError("Cette année est archivée.", code="year_archived")
    return enroll_pupils(plan, request)
