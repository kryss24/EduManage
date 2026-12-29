"""File d'attente des exports : création, traitement et nettoyage.

PostgreSQL suffit : `SKIP LOCKED` garantit qu'un export n'est pris que par un
seul processus. Voir `docs/deploiement-worker.md`.
"""

from __future__ import annotations

import io
import logging
import zipfile
from datetime import timedelta

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.academics.models import Classroom, Sequence
from apps.core.files import safe_name
from apps.core.rls import AdminReason, admin_context, school_context
from apps.grades.models import ReportCard
from apps.tenants.models import School

from .documents import (
    get_letterhead,
    published_cards,
    published_report_card_pdf,
    report_card_filename,
)
from .models import ACTIVE_STATUSES, ExportJob, ExportStatus

logger = logging.getLogger(__name__)

RETENTION = timedelta(hours=24)
MAX_ATTEMPTS = 3
# Sans signe de vie depuis ce délai (un bulletin prend moins d'une seconde),
# le processus qui traitait l'export est mort.
STALE_AFTER = timedelta(minutes=5)


class ClaimLost(Exception):
    """Un autre processus a repris l'export."""


def visible_exports(school: School):
    """Exports non expirés, sans charger les archives."""
    return (
        ExportJob.objects.for_school(school)
        .filter(expires_at__gt=timezone.now())
        .select_related("classroom", "sequence")
        .defer("archive")
    )


def export_filename(job: ExportJob) -> str:
    return f"bulletins-{safe_name(job.classroom.name)}-seq{job.sequence.number}.zip"


@transaction.atomic
def request_export(user, classroom: Classroom, sequence: Sequence) -> tuple[ExportJob, bool]:
    """`(export, créé)`. Une demande déjà en cours est rendue telle quelle."""
    # Deux clics simultanés s'attendent : un seul export est créé.
    School.objects.select_for_update(no_key=True).get(pk=classroom.school_id)
    mine = ExportJob.objects.filter(created_by=user, classroom=classroom, sequence=sequence)
    now = timezone.now()
    current = mine.filter(status__in=ACTIVE_STATUSES, expires_at__gt=now).first()
    if current is not None:
        return current, False
    # La nouvelle archive remplace l'ancienne : la base ne grossit pas.
    mine.delete()
    job = ExportJob.objects.create(
        school=classroom.school,
        created_by=user,
        classroom=classroom,
        sequence=sequence,
        total_students=ReportCard.objects.filter(classroom=classroom, sequence=sequence).count(),
        expires_at=now + RETENTION,
    )
    return job, True


@admin_context(AdminReason.WORKER)
def delete_expired() -> int:
    return ExportJob.objects.filter(expires_at__lte=timezone.now()).delete()[0]


@transaction.atomic
@admin_context(AdminReason.WORKER)
def claim_next() -> ExportJob | None:
    """Réserve l'export le plus ancien, ou un export abandonné par un processus mort."""
    now = timezone.now()
    abandoned = Q(status=ExportStatus.RUNNING, heartbeat_at__lt=now - STALE_AFTER)
    job = (
        ExportJob.objects.filter(
            Q(status=ExportStatus.PENDING) | abandoned,
            expires_at__gt=now,
        )
        .select_for_update(skip_locked=True)
        .order_by("created_at")
        .first()
    )
    if job is None:
        return None
    job.status, job.heartbeat_at = ExportStatus.RUNNING, now
    job.attempts, job.processed_students = job.attempts + 1, 0
    job.save(update_fields=["status", "heartbeat_at", "attempts", "processed_students"])
    return job


def _update(job: ExportJob, **fields) -> None:
    """Écrit seulement si l'export appartient encore à ce processus."""
    mine = ExportJob.objects.filter(pk=job.pk, status=ExportStatus.RUNNING, attempts=job.attempts)
    with school_context(job.school_id):
        updated = mine.update(heartbeat_at=timezone.now(), **fields)
    if not updated:
        raise ClaimLost


def _build_archive(job: ExportJob) -> bytes:
    """Un bulletin à la fois en mémoire ; seule l'archive grandit.

    Un contexte d'école par bulletin, et non un seul : l'avancement doit être
    enregistré au fur et à mesure.
    """
    with school_context(job.school_id):
        letterhead = get_letterhead(job.school)
        cards = published_cards().filter(classroom=job.classroom, sequence=job.sequence)
        cards = list(cards.order_by("student__matricule"))
    output, names, layouts = io.BytesIO(), set(), {}
    # Un PDF est déjà compressé : le compresser encore ne ferait que ralentir.
    with zipfile.ZipFile(output, "w", zipfile.ZIP_STORED) as archive:
        for position, card in enumerate(cards, start=1):
            name = report_card_filename(card.student, card.sequence)
            if name in names:  # deux matricules identiques une fois nettoyés
                name = name.replace(".pdf", f"-{position}.pdf")
            names.add(name)
            with school_context(job.school_id):
                content = published_report_card_pdf(card, letterhead, layouts)
            archive.writestr(name, content)
            _update(job, processed_students=position)
    return output.getvalue()


def process(job: ExportJob) -> None:
    """Un échec n'arrête pas le processus : il est enregistré sur l'export."""
    if job.attempts > MAX_ATTEMPTS:
        logger.error("export_abandoned", extra={"job": str(job.pk)})
        _fail(job)
        return
    try:
        archive = _build_archive(job)
        _update(job, status=ExportStatus.COMPLETED, archive=archive)
    except ClaimLost:
        logger.warning("export_claim_lost", extra={"job": str(job.pk)})
    except Exception:
        logger.exception("export_failed", extra={"job": str(job.pk)})
        _fail(job)


def _fail(job: ExportJob) -> None:
    try:
        _update(job, status=ExportStatus.FAILED)
    except ClaimLost:
        logger.warning("export_claim_lost", extra={"job": str(job.pk)})


def run_pending(should_stop=lambda: False) -> int:
    """Traite tous les exports en attente et renvoie leur nombre."""
    done = 0
    while not should_stop() and (job := claim_next()) is not None:
        process(job)
        done += 1
    return done
