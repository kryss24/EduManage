"""Commencer, enregistrer et abandonner une préparation ; décider pour un élève."""

from __future__ import annotations

import json
from decimal import Decimal

from django.core.serializers.json import DjangoJSONEncoder
from django.db import transaction
from rest_framework.exceptions import NotFound, ValidationError

from apps.academics.api.services.enrollments import lock_school
from apps.academics.models import AcademicYear
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.finance.api.payment_queries import school_years, select_year
from apps.rollover.creation import lock_plan
from apps.rollover.draft import classes_by_name, default_answers
from apps.rollover.models import Outcome, PupilDecision, YearPlan
from apps.rollover.pupils import Pupil, pupils_of, targets_of
from apps.tenants.models import School

from .serializers import AnswersSerializer

# Encore modifiables une fois l'année créée.
PUPIL_RULES = {"pass_average", "below", "spread", "last_level", "unpaid"}


def _plain(answers: dict) -> dict:
    """Dates et identifiants en texte, comme la base les rendra."""
    return json.loads(json.dumps(answers, cls=DjangoJSONEncoder))


def _audit(request, action: str, plan: YearPlan) -> None:
    record_audit(
        request,
        action=action,
        entity_type="YearPlan",
        entity_id=plan.pk,
        metadata={"label": plan.answers["label"]},
        school=plan.school,
    )


@transaction.atomic
def start_plan(school: School, request) -> YearPlan:
    school = lock_school(school)
    source = select_year(school_years(school))
    if source is None:
        raise BusinessError("Créez d'abord une première année scolaire.", code="no_source_year")
    if YearPlan.objects.filter(school=school, year__isnull=True).exists():
        raise BusinessError("Une préparation est déjà commencée.", code="plan_already_started")
    later = AcademicYear.objects.filter(school=school, start_date__gt=source.start_date).first()
    if later is not None:
        raise BusinessError(
            f"L'année {later.label} existe déjà : activez-la avant de préparer la suivante.",
            code="next_year_exists",
        )
    plan = YearPlan.objects.create(
        school=school,
        source_year=source,
        answers=_plain(default_answers(source)),
        created_by=request.user,
    )
    _audit(request, "start_year_plan", plan)
    return plan


@transaction.atomic
def start_promotion(school: School, year_id, request) -> YearPlan:
    """Passage des élèves vers une année créée sans l'assistant."""
    school = lock_school(school)
    year = AcademicYear.objects.filter(school=school, pk=year_id, is_archived=False).first()
    if year is None:
        raise NotFound("Année scolaire introuvable.")
    if (plan := YearPlan.objects.filter(year=year).first()) is not None:
        return plan
    source = (
        AcademicYear.objects.filter(school=school, start_date__lt=year.start_date)
        .order_by("-start_date")
        .first()
    )
    if source is None:
        raise BusinessError("Aucune année ne précède celle-ci.", code="no_source_year")
    answers = default_answers(source) | {
        "label": year.label,
        "start_date": year.start_date,
        "end_date": year.end_date,
        "created": classes_by_name(source, year),
    }
    plan = YearPlan.objects.create(
        school=school,
        source_year=source,
        year=year,
        step=5,
        answers=_plain(answers),
        created_by=request.user,
    )
    _audit(request, "start_promotion", plan)
    return plan


def _lock_draft(plan: YearPlan) -> YearPlan:
    plan = lock_plan(plan)
    if plan.year_id:
        raise BusinessError("Cette année est déjà créée.", code="year_already_created")
    return plan


@transaction.atomic
def save_answers(plan: YearPlan, data: dict) -> YearPlan:
    plan = lock_plan(plan)
    if plan.year_id and not PUPIL_RULES.issuperset(data["answers"]):
        raise BusinessError("Cette année est déjà créée.", code="year_already_created")
    serializer = AnswersSerializer(data=data["answers"], partial=True, context={"plan": plan})
    serializer.is_valid(raise_exception=True)
    plan.answers |= _plain(serializer.validated_data)
    plan.step = data.get("step", plan.step)
    plan.save()
    return plan


@transaction.atomic
def abandon_plan(plan: YearPlan, request) -> None:
    plan = _lock_draft(plan)
    _audit(request, "abandon_year_plan", plan)
    plan.delete()


def _find_pupil(plan: YearPlan, student_id) -> Pupil:
    pupil = next((p for p in pupils_of(plan) if p.student.pk == student_id), None)
    if pupil is None:
        raise NotFound("Élève introuvable.")
    if pupil.is_enrolled:
        raise BusinessError(
            "Cet élève est déjà réinscrit : changez sa classe sur sa fiche.",
            code="already_enrolled",
        )
    return pupil


def _check_decision(plan: YearPlan, pupil: Pupil, data: dict) -> None:
    outcome, level = data["outcome"], str(pupil.classroom.level_id)
    if outcome not in (Outcome.ADMITTED, Outcome.REPEATS):
        data["target"] = ""
    else:
        target = next((t for t in targets_of(plan) if t.key == data["target"]), None)
        if target is None:
            raise ValidationError({"target": ["Choisissez une classe."]})
        if (target.level == level) != (outcome == Outcome.REPEATS):
            raise ValidationError({"target": ["Cette classe ne va pas avec la décision."]})
    below = pupil.is_complete and pupil.average < Decimal(str(plan.answers["pass_average"]))
    if outcome == Outcome.ADMITTED and below and not data["reason"]:
        raise ValidationError(
            {"reason": ["Indiquez pourquoi cet élève passe sous la moyenne demandée."]}
        )


@transaction.atomic
def decide(plan: YearPlan, student_id, data: dict, request) -> None:
    plan = lock_plan(plan)
    pupil = _find_pupil(plan, student_id)
    _check_decision(plan, pupil, data)
    decision = PupilDecision.objects.filter(plan=plan, student=pupil.student).first()
    decision = decision or PupilDecision(school=plan.school, plan=plan, student=pupil.student)
    decision.outcome, decision.target = data["outcome"], data["target"]
    decision.reason = data["reason"]
    decision.save()
    record_audit(
        request,
        action="decide_next_year",
        entity_type="Student",
        entity_id=student_id,
        metadata={"outcome": data["outcome"]},
        school=plan.school,
    )


@transaction.atomic
def undo_decision(plan: YearPlan, student_id) -> None:
    plan = lock_plan(plan)
    pupil = _find_pupil(plan, student_id)
    PupilDecision.objects.filter(plan=plan, student=pupil.student).delete()
