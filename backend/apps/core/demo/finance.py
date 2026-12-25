"""Pension de chaque classe de démonstration, en trois tranches."""

from datetime import date

from apps.finance.models import FeeConfig, FeeInstallment

from .context import DemoContext

_INSTALLMENTS = [
    ("Inscription", 50_000, date(2025, 9, 15)),
    ("Tranche 1", 60_000, date(2025, 11, 15)),
    ("Tranche 2", 40_000, date(2026, 2, 15)),
]


def seed_fees(ctx: DemoContext, classrooms):
    for classroom in classrooms:
        config = ctx.get_or_create(
            FeeConfig,
            "fee_configs",
            {"total_amount": sum(amount for _, amount, _ in _INSTALLMENTS)},
            classroom=classroom,
        )
        if config.installments.exists():
            continue  # pension déjà en place, peut-être modifiée depuis
        for order, (label, amount, due_date) in enumerate(_INSTALLMENTS, start=1):
            ctx.get_or_create(
                FeeInstallment,
                "fee_installments",
                {"label": label, "amount": amount, "due_date": due_date},
                fee_config=config,
                order=order,
            )
