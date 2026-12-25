"""Pension d'une classe : enregistrement, copie et suppression."""

from __future__ import annotations

import datetime

from django.db import transaction
from rest_framework.exceptions import NotFound, ValidationError

from apps.academics.api.services.assignments import lock_open_year
from apps.academics.api.services.enrollments import lock_school
from apps.academics.models import AcademicYear, Classroom
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.finance import locks
from apps.finance.models import FeeConfig, FeeInstallment
from apps.finance.money import format_amount
from apps.tenants.models import School

_FIELDS = ("label", "amount", "due_date")


def _audit(request, action: str, config: FeeConfig, metadata: dict) -> None:
    record_audit(
        request,
        action=action,
        entity_type="FeeConfig",
        entity_id=config.id,
        metadata={"classroom": str(config.classroom_id), **metadata},
        school=config.school,
    )


def _has_payments(detail: str) -> BusinessError:
    return BusinessError(detail, code="fee_config_has_payments")


def check_schedule(year: AcademicYear, total_amount: int, installments: list[dict]) -> None:
    """Somme exacte ; échéances dans l'année, chacune après la précédente."""
    errors = []
    if sum(item["amount"] for item in installments) != total_amount:
        errors.append(
            "La somme des tranches doit être exactement égale au montant total de la pension."
        )
    previous = None
    for number, item in enumerate(installments, start=1):
        due_date = item["due_date"]
        if not year.start_date <= due_date <= year.end_date:
            errors.append(
                f"Tranche {number} : l'échéance doit être comprise entre le "
                f"{year.start_date:%d/%m/%Y} et le {year.end_date:%d/%m/%Y}."
            )
        if previous is not None and due_date <= previous:
            errors.append(f"Tranche {number} : l'échéance doit suivre celle de la tranche d'avant.")
        previous = due_date
    if errors:
        raise ValidationError({"installments": errors})


def _config_of(classroom: Classroom) -> FeeConfig | None:
    return FeeConfig.objects.filter(classroom=classroom).prefetch_related("installments").first()


def _snapshot(config: FeeConfig) -> dict:
    """Total et tranches, pour l'audit : ces montants ne sont pas personnels."""
    items = FeeInstallment.objects.filter(fee_config=config)
    return {
        "total_amount": config.total_amount,
        "installments": [[i.label, i.amount, i.due_date.isoformat()] for i in items],
    }


def _replace_installments(config: FeeConfig, items: list[dict]) -> None:
    """Met à jour les tranches par position, pour garder celles qui sont payées."""
    # Verrouillées : un paiement en cours sur l'une d'elles est attendu.
    current = list(config.installments.select_for_update(no_key=True))
    for installment in current[len(items) :]:
        if locks.is_installment_locked(installment):
            raise _has_payments(
                f"La tranche « {installment.label} » a des paiements : elle ne peut pas être "
                "supprimée."
            )
        installment.delete()
    for order, item in enumerate(items, start=1):
        if order > len(current):
            FeeInstallment.objects.create(
                school=config.school, fee_config=config, order=order, **item
            )
            continue
        installment = current[order - 1]
        paid = locks.paid_amount(installment)
        if item["amount"] < paid:
            raise _has_payments(
                f"La tranche « {installment.label} » ne peut pas passer sous le montant déjà "
                f"payé ({format_amount(paid)})."
            )
        if any(getattr(installment, field) != item[field] for field in _FIELDS):
            for field in _FIELDS:
                setattr(installment, field, item[field])
            installment.save()


def _write(classroom: Classroom, total_amount: int, items: list[dict], request) -> FeeConfig:
    """Crée ou remplace la pension. À appeler sous le verrou de l'école."""
    year = lock_open_year(classroom)
    check_schedule(year, total_amount, items)
    config = _config_of(classroom)
    if config is None:
        config = FeeConfig.objects.create(
            school=classroom.school, classroom=classroom, total_amount=total_amount
        )
        _replace_installments(config, items)
        _audit(request, "create_fee_config", config, _snapshot(config))
        return config
    before = _snapshot(config)
    config.total_amount = total_amount
    config.save()
    _replace_installments(config, items)
    after = _snapshot(config)
    if before != after:
        _audit(request, "update_fee_config", config, {"old": before, "new": after})
    return config


@transaction.atomic
def set_fee_config(classroom: Classroom, data: dict, request) -> FeeConfig:
    lock_school(classroom.school)
    return _write(classroom, data["total_amount"], data["installments"], request)


@transaction.atomic
def create_fee_config(classroom: Classroom, data: dict, request) -> FeeConfig:
    """Comme `set_fee_config`, mais refuse de remplacer une pension existante."""
    lock_school(classroom.school)
    if FeeConfig.objects.filter(classroom=classroom).exists():
        raise BusinessError(
            f"La classe {classroom.name} a déjà une pension.", code="fee_config_already_exists"
        )
    return _write(classroom, data["total_amount"], data["installments"], request)


@transaction.atomic
def delete_fee_config(config: FeeConfig, request) -> None:
    lock_school(config.school)
    lock_open_year(config.classroom)
    if locks.is_config_locked(config):
        raise _has_payments(
            "Des paiements existent déjà : cette pension ne peut pas être supprimée."
        )
    snapshot, config_id = _snapshot(config), config.pk
    config.delete()
    config.pk = config_id
    _audit(request, "delete_fee_config", config, snapshot)


def _shift_years(date: datetime.date, years: int) -> datetime.date:
    try:
        return date.replace(year=date.year + years)
    except ValueError:  # 29 février
        return date.replace(year=date.year + years, day=28)


def _copied_items(source: FeeConfig, target: Classroom) -> list[dict]:
    """Tranches de la source ; vers une autre année, les échéances sont décalées."""
    years = target.academic_year.start_date.year - source.classroom.academic_year.start_date.year
    return [
        {
            "label": item.label,
            "amount": item.amount,
            "due_date": _shift_years(item.due_date, years),
        }
        for item in source.installments.all()
    ]


def _copy_targets(school: School, source_id, target_ids: list) -> list[Classroom]:
    wanted = set(target_ids) - {source_id}
    if not wanted:
        raise ValidationError({"target_classrooms": ["Choisissez au moins une autre classe."]})
    targets = list(
        Classroom.objects.for_school(school)
        .filter(pk__in=wanted)
        .select_related("academic_year", "level")
        .order_by("academic_year__start_date", "level__order", "name")
    )
    if len(targets) != len(wanted):
        raise NotFound("Une classe cible est introuvable.")
    return targets


def _check_can_overwrite(targets: list[Classroom], overwrite: bool) -> None:
    configured = FeeConfig.objects.filter(classroom__in=targets).select_related("classroom")
    configured = list(configured.prefetch_related("installments"))
    if configured and not overwrite:
        names = ", ".join(config.classroom.name for config in configured)
        raise BusinessError(f"Pension déjà définie pour : {names}.", "target_already_configured")
    for config in configured:
        if locks.is_config_locked(config):
            raise _has_payments(
                f"La classe {config.classroom.name} a déjà des paiements : sa pension ne peut pas "
                "être écrasée."
            )


@transaction.atomic
def copy_fee_config(school: School, data: dict, request) -> list[FeeConfig]:
    """Copie la pension d'une classe vers d'autres : toutes ou aucune."""
    school = lock_school(school)
    source_id = data["source_classroom"]
    source_classroom = Classroom.objects.for_school(school).filter(pk=source_id).first()
    if source_classroom is None:
        raise NotFound("Classe source introuvable.")
    source = _config_of(source_classroom)
    if source is None:
        raise ValidationError({"source_classroom": ["Cette classe n'a pas de pension à copier."]})

    targets = _copy_targets(school, source_id, data["target_classrooms"])
    for target in targets:
        lock_open_year(target)
    _check_can_overwrite(targets, data.get("overwrite", False))
    copies = []
    for target in targets:
        try:
            items = _copied_items(source, target)
            copies.append(_write(target, source.total_amount, items, request))
        except ValidationError as exc:
            messages = [f"{target.name} : {message}" for message in exc.detail["installments"]]
            raise ValidationError({"target_classrooms": messages}) from exc
    metadata = {"targets": [str(target.id) for target in targets]}
    _audit(request, "copy_fee_config", source, metadata)
    return copies
