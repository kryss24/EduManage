"""Ce que l'assistant affiche à côté des réponses."""

from __future__ import annotations

from collections import Counter

from django.db.models import Count, Q

from apps.academics.models import AcademicYear, Classroom, ClassroomTeacher, Level, Subject, Teacher
from apps.finance.models import FeeConfig
from apps.rollover.blockers import blockers
from apps.rollover.copying import source_lessons, source_subjects
from apps.rollover.models import Outcome, VacantPost, YearPlan
from apps.rollover.pupils import count_outcomes, pupils_of, targets_of
from apps.scheduling.models import TimetableEntry
from apps.tenants.models import School


def _by_section(queryset, section: str) -> Counter:
    return Counter(queryset.values_list("classroom", section))


def _source_classes(plan: YearPlan) -> list[dict]:
    year = plan.source_year
    subjects = _by_section(
        Subject.objects.filter(classroom__academic_year=year), "teacher__language_section"
    )
    lessons = _by_section(
        TimetableEntry.objects.filter(academic_year=year), "subject__teacher__language_section"
    )
    configs = FeeConfig.objects.filter(academic_year=year).prefetch_related("installments")
    fees = {config.classroom_id: config for config in configs}
    rows = []
    for item in Classroom.objects.filter(academic_year=year).order_by("level__order", "name"):
        config = fees.get(item.pk)
        rows.append(
            {
                "id": item.pk,
                "name": item.name,
                "fee_total": config and config.total_amount,
                "installments_count": len(config.installments.all()) if config else 0,
                "fr_subjects": subjects[item.pk, "FR"],
                "en_subjects": subjects[item.pk, "EN"],
                "fr_lessons": lessons[item.pk, "FR"],
                "en_lessons": lessons[item.pk, "EN"],
            }
        )
    return rows


def plan_view(plan: YearPlan) -> dict:
    pupils = pupils_of(plan)
    debts = [pupil.debt for pupil in pupils if pupil.debt]
    teachers = Teacher.objects.filter(school=plan.school_id, is_active=True)
    gone = ClassroomTeacher.objects.filter(
        classroom__academic_year=plan.source_year, teacher__is_active=False
    ).select_related("teacher")
    return {
        "plan": plan,
        "levels": Level.objects.filter(school=plan.school_id).order_by("order"),
        "teachers": [
            {"id": item.pk, "name": str(item), "section": item.language_section}
            for item in teachers
        ],
        "source_classes": _source_classes(plan),
        "inactive_teachers": sorted({str(post.teacher) for post in gone}),
        "debts": {"students_count": len(debts), "amount": sum(debts)},
        "pupils": count_outcomes(pupils),
        "blockers": blockers(plan, pupils) if plan.year_id is None else [],
    }


def year_counts(school: School) -> list[dict]:
    """Élèves inscrits, année par année."""
    years = AcademicYear.objects.filter(school=school).annotate(
        total=Count("enrollments", filter=Q(enrollments__student__is_active=True))
    )
    return [{"year": year.pk, "students_count": year.total} for year in years]


def waiting_counts(plans: list[YearPlan]) -> dict:
    """Élèves encore à réinscrire, pour les années créées et ouvertes."""
    return {
        plan.pk: sum(
            not pupil.is_enrolled and pupil.outcome != Outcome.LEAVES for pupil in pupils_of(plan)
        )
        for plan in plans
        if plan.year_id and not plan.year.is_archived
    }


def pupils_view(plan: YearPlan, classroom_id=None) -> dict:
    """Une classe de départ à la fois ; la première à défaut."""
    pupils = pupils_of(plan)
    classrooms = {pupil.classroom.pk: pupil.classroom for pupil in pupils}
    if classroom_id not in classrooms:
        classroom_id = next(iter(classrooms), None)
    shown = [pupil for pupil in pupils if pupil.classroom.pk == classroom_id]
    taken = Counter(pupil.target for pupil in pupils if pupil.target)
    return {
        "label": plan.year.label if plan.year_id else plan.answers["label"],
        "pass_average": plan.answers["pass_average"],
        "classrooms": [
            {
                "id": pk,
                "name": item.name,
                "level": item.level_id,
                "counts": count_outcomes([p for p in pupils if p.classroom.pk == pk]),
            }
            for pk, item in classrooms.items()
        ],
        "classroom": classroom_id,
        "targets": [
            {
                "key": target.key,
                "name": target.name,
                "level": target.level,
                "capacity": target.capacity,
                "pupils_count": taken[target.key],
            }
            for target in targets_of(plan)
        ],
        "counts": count_outcomes(pupils),
        "students": shown,
    }


def vacant_posts(school: School, year_id=None) -> list[dict]:
    posts = VacantPost.objects.filter(school=school).select_related("classroom")
    if year_id:
        posts = posts.filter(classroom__academic_year=year_id)
    else:
        posts = posts.filter(classroom__academic_year__is_active=True)
    return [
        {
            "classroom": post.classroom_id,
            "classroom_name": post.classroom.name,
            "section": post.section,
            "subjects_count": source_subjects(post.source_id, post.section).count(),
            "lessons_count": (
                source_lessons(post.source_id, post.section).count() if post.with_lessons else 0
            ),
        }
        for post in posts.order_by("classroom__level__order", "classroom__name", "section")
    ]
