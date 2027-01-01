"""Années scolaires : activation, archivage et suppression."""

from __future__ import annotations

from django.db import transaction

from apps.academics.models import AcademicYear
from apps.core.audit import record_audit
from apps.tenants.models import School

from .errors import AcademicConflictError, YearArchivedError, check_year_not_archived


def activate_academic_year(year: AcademicYear, request=None) -> AcademicYear:
    """Active une année scolaire de manière atomique.

    Désactive l'éventuelle autre année active de la même école.
    Refusée (409) si l'année est archivée.
    Sans effet (idempotent) si l'année est déjà active.
    """
    with transaction.atomic():
        # Verrouiller l'école pour sérialiser les activations concurrentes au sein d'une même école
        School.objects.select_for_update(no_key=True).get(pk=year.school_id)
        locked_year = AcademicYear.objects.select_for_update().get(pk=year.pk)

        if locked_year.is_archived:
            raise YearArchivedError("Impossible d'activer une année scolaire archivée.")

        if locked_year.is_active:
            return locked_year

        # Désactiver toute autre année active de l'école
        AcademicYear.objects.select_for_update().filter(
            school=locked_year.school, is_active=True
        ).exclude(pk=locked_year.pk).update(is_active=False)

        locked_year.is_active = True
        locked_year.save(update_fields=["is_active", "updated_at"])

        record_audit(
            request,
            action="activate_academic_year",
            entity_type="AcademicYear",
            entity_id=locked_year.id,
            metadata={"label": locked_year.label},
            school=locked_year.school,
        )

        return locked_year


def archive_academic_year(year: AcademicYear, request=None) -> AcademicYear:
    """Archive une année scolaire de manière atomique.

    Refusée (409) si l'année est active.
    Sans effet (idempotent) si l'année est déjà archivée.
    """
    with transaction.atomic():
        locked_year = AcademicYear.objects.select_for_update().get(pk=year.pk)

        if locked_year.is_active:
            raise AcademicConflictError(
                "Impossible d'archiver l'année scolaire active. "
                "Veuillez activer d'abord une autre année scolaire."
            )

        if locked_year.is_archived:
            return locked_year

        locked_year.is_archived = True
        locked_year.save(update_fields=["is_archived", "updated_at"])

        record_audit(
            request,
            action="archive_academic_year",
            entity_type="AcademicYear",
            entity_id=locked_year.id,
            metadata={"label": locked_year.label},
            school=locked_year.school,
        )

        return locked_year


def set_debts_waived(year: AcademicYear, waived: bool, request=None) -> AcademicYear:
    """Cache ou montre de nouveau aux parents les impayés d'une année, même archivée."""
    if year.is_active:
        raise AcademicConflictError("Cette année est en cours.", code="year_active")
    if year.debts_waived != waived:
        year.debts_waived = waived
        year.save(update_fields=["debts_waived", "updated_at"])
        record_audit(
            request,
            action="set_debts_waived",
            entity_type="AcademicYear",
            entity_id=year.id,
            metadata={"waived": waived},
            school=year.school,
        )
    return year


def delete_academic_year(year: AcademicYear, request=None) -> None:
    """Supprime une année scolaire si elle n'a ni séquences ni classes."""
    check_year_not_archived(year)

    if year.sequences.exists() or year.classrooms.exists():
        raise AcademicConflictError(
            "Impossible de supprimer cette année scolaire car des séquences "
            "ou des classes y sont rattachées."
        )

    year_id = str(year.id)
    label = year.label
    school = year.school

    year.delete()

    record_audit(
        request,
        action="delete_academic_year",
        entity_type="AcademicYear",
        entity_id=year_id,
        metadata={"label": label},
        school=school,
    )
