"""Ce qui empêche de créer l'année, étape par étape."""

from __future__ import annotations

import datetime

from rest_framework.exceptions import ValidationError

from apps.academics.models import AcademicYear
from apps.finance.api.services import check_schedule
from apps.tenants.plans import limits_for

from .fees import schedules
from .models import YearPlan
from .pupils import Pupil, overfull


def parsed(answers: dict) -> AcademicYear:
    """Année pas encore enregistrée, pour contrôler les dates."""
    return AcademicYear(
        label=answers["label"],
        start_date=datetime.date.fromisoformat(answers["start_date"]),
        end_date=datetime.date.fromisoformat(answers["end_date"]),
    )


def _year(plan: YearPlan, year: AcademicYear) -> list[str]:
    others = AcademicYear.objects.filter(school=plan.school_id)
    messages = []
    if others.filter(label__iexact=year.label).exists():
        messages.append(f"L'année « {year.label} » existe déjà.")
    if year.end_date <= year.start_date:
        messages.append("La fin de l'année doit venir après son début.")
    elif others.filter(start_date__lte=year.end_date, end_date__gte=year.start_date).exists():
        messages.append("Ces dates chevauchent une autre année scolaire.")
    return messages


def _sequences(answers: dict, year: AcademicYear) -> list[str]:
    if not answers["keep_sequences"]:
        return []
    if len(answers["sequences"]) != 6:
        return ["Indiquez les dates des 6 séquences."]
    previous = None
    for number, item in enumerate(answers["sequences"], start=1):
        start = datetime.date.fromisoformat(item["start_date"])
        end = datetime.date.fromisoformat(item["end_date"])
        if end <= start:
            return [f"Séquence {number} : la fin doit venir après le début."]
        if start < year.start_date or end > year.end_date:
            return [f"Séquence {number} : ses dates sortent de l'année scolaire."]
        if previous is not None and start <= previous:
            return [f"Séquence {number} : elle commence avant la fin de la précédente."]
        previous = end
    return []


def _classes(plan: YearPlan) -> list[str]:
    answers = plan.answers
    if not answers["keep_classes"]:
        return []
    names = [item["name"].strip().lower() for item in answers["classes"] if item["kept"]]
    messages = []
    if not names:
        messages.append("Gardez au moins une classe.")
    if "" in names:
        messages.append("Donnez un nom à chaque classe.")
    elif len(set(names)) != len(names):
        messages.append("Deux classes portent le même nom.")
    limit = limits_for(plan.school).classrooms
    if limit is not None and len(names) > limit:
        messages.append(
            f"L'offre {plan.school.get_plan_display()} est limitée à {limit} classes par année."
        )
    return messages


def _fees(plan: YearPlan, year: AcademicYear) -> list[str]:
    names = {item["key"]: item["name"] for item in plan.answers["classes"]}
    messages = []
    for key, item in schedules(plan).items():
        if len(item["installments"]) < item["expected"]:
            return ["Indiquez la date de chaque tranche."]
        if any(row["amount"] <= 0 for row in item["installments"]):
            messages.append(f"{names[key]} : le montant est trop petit pour ses tranches.")
            continue
        try:
            check_schedule(year, item["total_amount"], item["installments"])
        except ValidationError as exc:
            messages += [f"{names[key]} : {text}" for text in exc.detail["installments"]]
    return messages


def crowded(plan: YearPlan, pupils: list[Pupil]) -> list[str]:
    return [
        f"{target.name} : {count} élèves pour {target.capacity} places."
        for target, count in overfull(plan, pupils)
    ]


def blockers(plan: YearPlan, pupils: list[Pupil]) -> list[dict]:
    """Vide : l'année peut être créée."""
    year = parsed(plan.answers)
    found = {1: _year(plan, year) + _sequences(plan.answers, year), 2: _classes(plan)}
    found[4] = _fees(plan, year)
    if plan.answers["promotion"] == "NOW":
        found[5] = crowded(plan, pupils)
    return [{"step": step, "message": text} for step, texts in found.items() for text in texts]
