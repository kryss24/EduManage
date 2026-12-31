"""File d'attente : reprise après un arrêt, concurrence, mémoire, commande."""

import io
import os
import signal
import threading
import zipfile
from datetime import timedelta
from decimal import Decimal
from pathlib import Path

import pytest
from django.core.management import call_command
from django.db import IntegrityError, connection, transaction
from django.utils import timezone

from apps.academics.models import Student
from apps.accounts.models import User
from apps.grades.models import ReportCard, ReportCardLine
from apps.reports import exports
from apps.reports.management.commands import run_worker
from apps.reports.models import ExportJob
from tests.academics.student_helpers import make_student
from tests.factories import UserFactory

pytestmark = pytest.mark.django_db


@pytest.fixture
def author(school):
    return UserFactory(school=school)


@pytest.fixture
def job(author, classroom, sequence, published):
    return exports.request_export(author, classroom, sequence)[0]


def abandon(job):
    """Le processus est mort il y a longtemps."""
    old = timezone.now() - exports.STALE_AFTER - timedelta(seconds=1)
    ExportJob.objects.filter(pk=job.pk).update(heartbeat_at=old)


def test_exports_are_handled_in_order(school, classroom, sequence, published):
    jobs = [
        exports.request_export(UserFactory(school=school), classroom, sequence)[0] for _ in range(3)
    ]
    claimed = [exports.claim_next() for _ in range(4)]
    assert claimed == [*jobs, None]


def test_an_abandoned_export_is_taken_again(job):
    first = exports.claim_next()
    assert exports.claim_next() is None  # en cours de traitement
    abandon(job)
    second = exports.claim_next()
    assert (second.pk, second.attempts) == (job.pk, 2)
    exports.process(first)  # l'ancien processus se réveille : il n'écrit rien
    job.refresh_from_db()
    assert (job.status, job.processed_students) == ("RUNNING", 0)
    exports.process(second)
    job.refresh_from_db()
    assert job.status == "COMPLETED"


def test_an_export_that_kills_the_worker_is_not_retried_forever(job):
    for _ in range(exports.MAX_ATTEMPTS):
        assert exports.claim_next() is not None
        abandon(job)
    assert exports.run_pending() == 1
    job.refresh_from_db()
    assert job.status == "FAILED"
    assert exports.run_pending() == 0


def test_expired_exports_are_not_handled(job):
    ExportJob.objects.update(expires_at=timezone.now())
    assert exports.claim_next() is None


def test_names_that_become_equal_do_not_overwrite_each_other(job, published):
    for student, matricule in zip(published, ("A/1", "A 1", "A-1"), strict=True):
        Student.objects.filter(pk=student.pk).update(matricule=matricule)
    exports.run_pending()
    job.refresh_from_db()
    assert len(set(zipfile.ZipFile(io.BytesIO(job.archive)).namelist())) == 3


def test_the_database_keeps_exports_consistent(job):
    fields = {
        "school": job.school,
        "created_by": job.created_by,
        "classroom": job.classroom,
        "sequence": job.sequence,
        "total_students": 3,
        "expires_at": job.expires_at,
    }
    wrong = [{}, {"status": "COMPLETED"}, {"status": "FAILED", "processed_students": 4}]
    for values in wrong:
        with pytest.raises(IntegrityError), transaction.atomic():
            ExportJob.objects.bulk_create([ExportJob(**fields, **values)])


def test_deleting_the_author_deletes_the_export(job):
    User.objects.filter(pk=job.created_by_id).delete()
    assert not ExportJob.objects.exists()


def resident_memory():
    """Mémoire occupée par le processus, en octets (Linux)."""
    pages = int(Path("/proc/self/statm").read_text().split()[1])
    return pages * os.sysconf("SC_PAGE_SIZE")


def test_sixty_report_cards_use_little_memory(author, classroom, sequence, published, monkeypatch):
    source = ReportCard.objects.prefetch_related("lines").first()
    line = source.lines.first()
    for _ in range(57):
        card = ReportCard.objects.create(
            **{
                field.attname: getattr(source, field.attname)
                for field in ReportCard._meta.fields
                if field.name not in ("id", "student", "created_at", "updated_at")
            },
            student=make_student(classroom),
        )
        ReportCardLine.objects.create(
            school=card.school,
            report_card=card,
            subject=line.subject,
            subject_name="Mathématiques",
            teacher_name="Marie",
            coefficient=4,
            value=Decimal("12"),
            class_average=Decimal("12"),
        )
    job, _ = exports.request_export(author, classroom, sequence)
    seen, update = [resident_memory()], exports._update

    def measured(*args, **fields):
        seen.append(resident_memory())
        update(*args, **fields)

    monkeypatch.setattr(exports, "_update", measured)
    exports.run_pending()
    job.refresh_from_db()
    assert (job.status, job.processed_students) == ("COMPLETED", 60)
    assert len(seen) == 62  # avant, à chaque bulletin, puis l'archive complète
    assert max(seen) - seen[0] < 80 * 1024 * 1024


def test_run_once(job, capsys):
    ExportJob.objects.create(
        school=job.school,
        created_by=UserFactory(school=job.school),
        classroom=job.classroom,
        sequence=job.sequence,
        total_students=3,
        expires_at=timezone.now(),
    )
    call_command("run_worker", "--once")
    assert (
        "1 export(s) traité(s), 1 archive(s) expirée(s), 0 alerte(s) envoyée(s)."
        in capsys.readouterr().out
    )
    job.refresh_from_db()
    assert job.status == "COMPLETED"


def test_the_worker_finishes_then_stops_when_asked(job, monkeypatch, capsys):
    monkeypatch.setattr(run_worker, "close_old_connections", lambda: None)
    previous = {name: signal.getsignal(name) for name in (signal.SIGTERM, signal.SIGINT)}
    process = exports.process

    def stopped_during_the_job(claimed):
        os.kill(os.getpid(), signal.SIGTERM)
        process(claimed)

    monkeypatch.setattr(exports, "process", stopped_during_the_job)
    try:
        call_command("run_worker", interval=0.01)
    finally:
        for name, handler in previous.items():
            signal.signal(name, handler)
    job.refresh_from_db()
    assert job.status == "COMPLETED"
    assert "Worker arrêté." in capsys.readouterr().out


@pytest.mark.django_db(transaction=True)
def test_two_workers_never_take_the_same_export(school, classroom, sequence, published):
    for _ in range(4):
        exports.request_export(UserFactory(school=school), classroom, sequence)
    claimed, start = [], threading.Barrier(4)

    def work():
        start.wait()
        try:
            while (job := exports.claim_next()) is not None:
                claimed.append(job.pk)
        finally:
            connection.close()

    threads = [threading.Thread(target=work) for _ in range(4)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert len(claimed) == len(set(claimed)) == 4
