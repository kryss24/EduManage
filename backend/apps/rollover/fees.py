"""Pension de l'année suivante : tranches recalculées et échéances."""

from __future__ import annotations

import datetime

from apps.finance.models import FeeConfig

from .draft import shift_years
from .models import YearPlan


def split(total: int, old_amounts: list[int]) -> list[int]:
    """Répartit un nouveau total comme l'ancien ; la dernière tranche prend le reste."""
    old_total = sum(old_amounts)
    if total == old_total:
        return old_amounts
    amounts = [total * amount // old_total // 100 * 100 for amount in old_amounts[:-1]]
    return [*amounts, total - sum(amounts)]


def raised(total: int, answers: dict) -> int:
    """Hausse de toute l'école, à la centaine de francs la plus proche."""
    value = answers["raise_value"]
    if answers["raise_unit"] == "AMOUNT":
        return total + value
    return (total * (100 + value) + 5000) // 10_000 * 100


def schedules(plan: YearPlan) -> dict[str, dict]:
    """Par clé de classe : le total et les tranches à créer."""
    answers = plan.answers
    if answers["fees"] == "LATER" or not answers["keep_classes"]:
        return {}
    configs = FeeConfig.objects.filter(academic_year=plan.source_year).prefetch_related(
        "installments"
    )
    configs = {str(config.classroom_id): config for config in configs}
    amounts = {}
    if answers["fees"] == "RAISE":
        # Montants changés à la main, classe par classe.
        amounts = {item["classroom"]: item["amount"] for item in answers["fee_amounts"]}
    chosen = [datetime.date.fromisoformat(day) for day in answers["due_dates"]]
    found = {}
    for item in answers["classes"]:
        config = configs.get(str(item["source"]))
        if config is None or not item["kept"]:
            continue
        old = list(config.installments.all())
        total = config.total_amount
        if answers["fees"] == "RAISE":
            total = amounts.get(item["key"]) or raised(total, answers)
        dates = [shift_years(row.due_date) for row in old]
        if not answers["shift_due_dates"]:
            dates = chosen[: len(old)]
        found[item["key"]] = {
            "total_amount": total,
            "installments": [
                {"label": row.label, "amount": amount, "due_date": day}
                for row, amount, day in zip(
                    old, split(total, [row.amount for row in old]), dates, strict=False
                )
            ],
            "expected": len(old),
        }
    return found
