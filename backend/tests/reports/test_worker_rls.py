"""Le worker sert toutes les écoles, une à la fois, avec le rôle restreint."""

import io
import zipfile

import pytest
from django.core.management import call_command
from django.db import connection

from apps.reports import exports
from apps.reports.models import ExportStatus
from tests.academics.student_helpers import make_classroom
from tests.factories import SequenceFactory, UserFactory
from tests.rls_testkit import restricted_role

pytestmark = [pytest.mark.django_db(transaction=True), pytest.mark.usefixtures("enforced")]


def test_the_worker_serves_every_school(school, other_school, classroom, sequence, published):
    empty = make_classroom(other_school)
    jobs = [
        exports.request_export(UserFactory(school=school), classroom, sequence)[0],
        exports.request_export(
            UserFactory(school=other_school),
            empty,
            SequenceFactory(school=other_school, academic_year=empty.academic_year),
        )[0],
    ]
    with restricted_role():
        call_command("run_worker", "--once")
    sizes = []
    for job in jobs:
        job.refresh_from_db()
        assert job.status == ExportStatus.COMPLETED
        sizes.append(len(zipfile.ZipFile(io.BytesIO(job.archive)).namelist()))
    assert sizes[0] == jobs[0].total_students > 0
    assert sizes[1] == 0


def test_progress_is_saved_before_the_end(school, classroom, sequence, published, monkeypatch):
    """Un contexte ouvert pendant tout l'export cacherait son avancement."""
    exports.request_export(UserFactory(school=school), classroom, sequence)
    open_transactions = []
    update = exports._update

    def spy(job, **fields):
        open_transactions.append(connection.in_atomic_block)
        update(job, **fields)

    monkeypatch.setattr(exports, "_update", spy)
    with restricted_role():
        exports.run_pending()
    assert open_transactions and not any(open_transactions)
