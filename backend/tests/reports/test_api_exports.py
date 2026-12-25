"""Export des bulletins d'une classe : demande, suivi, archive, droits."""

import io
import uuid
import zipfile
from datetime import timedelta

import pytest
from django.utils import timezone

from apps.core.models import AuditLog
from apps.reports import exports
from apps.reports.models import ExportJob
from tests.academics.student_helpers import make_classroom
from tests.factories import SuperAdminFactory, UserFactory
from tests.grades.grade_helpers import make_sequence, make_teacher

from .document_helpers import EXPORTS, ask_export, text_of

pytestmark = pytest.mark.django_db


@pytest.fixture
def job(direction, classroom, sequence, published):
    return ask_export(direction, classroom, sequence).json()


def follow(client, job):
    return client.get(f"{EXPORTS}{job['job_id']}/")


def download(client, job):
    url = f"{EXPORTS}{job['job_id']}/download/"
    return client.get(url, headers={"Accept": "application/zip"})


def test_the_whole_journey(direction, classroom, sequence, published):
    response = ask_export(direction, classroom, sequence)
    assert response.status_code == 202
    job = response.json()
    assert job.pop("expires_at")
    assert job == {
        "job_id": job["job_id"],
        "classroom": str(classroom.id),
        "classroom_name": "CP1",
        "sequence": str(sequence.id),
        "sequence_number": 1,
        "status": "PENDING",
        "progress": 0,
        "total_students": 3,
        "processed_students": 0,
        "filename": None,
        "download_url": None,
        "error": None,
    }
    early = download(direction, job)
    assert (early.status_code, early.json()["code"]) == (409, "export_not_ready")

    assert exports.run_pending() == 1
    done = follow(direction, job).json()
    assert (done["status"], done["progress"], done["processed_students"]) == ("COMPLETED", 100, 3)
    assert done["filename"] == "bulletins-CP1-seq1.zip"
    response = direction.get(done["download_url"])
    assert response["Content-Type"] == "application/zip"
    assert response["Content-Disposition"] == 'attachment; filename="bulletins-CP1-seq1.zip"'
    archive = zipfile.ZipFile(io.BytesIO(response.content))
    assert archive.testzip() is None
    names = {f"bulletin-{student.matricule}-seq1.pdf": student for student in published}
    assert set(archive.namelist()) == set(names)
    for name, student in names.items():
        assert student.last_name in text_of(archive.read(name))

    logs = AuditLog.objects.filter(entity_type="ExportJob").order_by("created_at")
    assert [log.action for log in logs] == ["export_report_cards", "download_report_cards"]
    assert logs[0].metadata == {"classroom": str(classroom.id), "sequence": 1, "report_cards": 3}


def test_nothing_to_export_before_publication(direction, classroom, sequence, complete):
    response = ask_export(direction, classroom, sequence)
    assert (response.status_code, response.json()["code"]) == (409, "sequence_not_published")
    assert not ExportJob.objects.exists()


def test_asking_again_does_not_pile_up_exports(direction, classroom, sequence, job):
    assert ask_export(direction, classroom, sequence).json()["job_id"] == job["job_id"]
    exports.run_pending()
    new = ask_export(direction, classroom, sequence).json()
    assert new["job_id"] != job["job_id"]
    assert ExportJob.objects.count() == 1  # la nouvelle archive remplace l'ancienne
    assert AuditLog.objects.filter(action="export_report_cards").count() == 2


def test_a_failed_export_is_reported_without_details(direction, job, monkeypatch):
    def broken(*_):
        raise RuntimeError("secret interne")

    monkeypatch.setattr(exports, "published_report_card_pdf", broken)
    exports.run_pending()
    shown = follow(direction, job).json()
    assert shown["status"] == "FAILED" and shown["download_url"] is None
    assert "échoué" in shown["error"] and "secret" not in shown["error"]
    assert download(direction, job).status_code == 409


def test_an_expired_export_is_gone(direction, job):
    exports.run_pending()
    ExportJob.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
    assert follow(direction, job).status_code == 404
    assert download(direction, job).status_code == 404
    assert exports.delete_expired() == 1
    assert not ExportJob.objects.exists()


RIGHTS = {"SCHOOL_ADMIN": (202, 200), "TEACHER": (404, 404), "CASHIER": (403, 403),
          "PARENT": (403, 403)}  # fmt: skip


@pytest.mark.parametrize("role", RIGHTS)
def test_rights_of_the_other_accounts(auth_client, school, classroom, sequence, job, role):
    exports.run_pending()
    client = auth_client(UserFactory(school=school, role=role))
    asked, read = RIGHTS[role]
    assert follow(client, job).status_code == read
    assert download(client, job).status_code == read
    assert ask_export(client, classroom, sequence).status_code == asked


def test_a_teacher_exports_their_class_and_the_direction_can_follow(
    auth_client, teacher, direction, classroom, sequence, published
):
    job = ask_export(teacher, classroom, sequence).json()
    exports.run_pending()
    assert download(teacher, job).status_code == 200
    assert download(direction, job).status_code == 200
    # Un collègue de la même classe n'est pas l'auteur.
    colleague = auth_client(make_teacher(classroom, "EN").user)
    assert follow(colleague, job).status_code == 404


def test_a_teacher_removed_from_the_class_loses_the_export(teacher, classroom, sequence, published):
    job = ask_export(teacher, classroom, sequence).json()
    exports.run_pending()
    classroom.classroom_teachers.all().delete()
    assert download(teacher, job).status_code == 404


def test_other_school_anonymous_and_super_admin(
    api_client, auth_client, school, classroom, sequence, job
):
    assert follow(api_client, job).status_code == 401
    stranger = auth_client(UserFactory())
    assert follow(stranger, job).status_code == 404
    assert ask_export(stranger, classroom, sequence).status_code == 404
    root = auth_client(SuperAdminFactory())
    root.defaults["HTTP_X_SCHOOL_ID"] = str(school.id)
    assert follow(root, job).status_code == 200
    assert ask_export(root, classroom, sequence).status_code == 202


def test_wrong_requests(direction, classroom, sequence, published, other_school):
    url = f"/api/classrooms/{classroom.id}/report-cards/export/"
    assert direction.post(url, {}, format="json").status_code == 400
    foreign = make_sequence(make_classroom(other_school).academic_year)
    assert ask_export(direction, classroom, foreign).status_code == 404
    assert follow(direction, {"job_id": uuid.uuid4()}).status_code == 404
