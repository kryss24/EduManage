"""Soumettre, valider, renvoyer, publier."""

from decimal import Decimal

import pytest

from apps.academics.models import AcademicYear
from apps.core.models import AuditLog
from apps.grades.models import ClassroomSequence, Grade, GradeWorkflowEvent, ReportCard
from apps.grades.signals import grades_published, grades_submitted
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import AcademicYearFactory

from .grade_helpers import line, make_grade, make_sequence, make_subject, save
from .workflow_helpers import (
    CARDS,
    WORKFLOW,
    act,
    grade_class,
    publish,
    publish_all,
    send_back,
    submit,
    target,
    validate,
)

pytestmark = pytest.mark.django_db

STEPS = {"submit": submit, "validate": validate, "return": send_back, "publish": publish}
# Pour arriver à chaque statut depuis « ouverte ».
PATHS = {
    "OPEN": [],
    "SUBMITTED": ["submit"],
    "VALIDATED": ["submit", "validate"],
    "PUBLISHED": ["submit", "validate", "publish"],
}


@pytest.mark.parametrize(
    ("status", "action", "result"),
    [
        ("OPEN", "submit", "SUBMITTED"),
        ("OPEN", "validate", "invalid_workflow_transition"),
        ("OPEN", "return", "invalid_workflow_transition"),
        ("OPEN", "publish", "invalid_workflow_transition"),
        ("SUBMITTED", "submit", "invalid_workflow_transition"),
        ("SUBMITTED", "validate", "VALIDATED"),
        ("SUBMITTED", "return", "OPEN"),
        ("SUBMITTED", "publish", "invalid_workflow_transition"),
        ("VALIDATED", "submit", "invalid_workflow_transition"),
        ("VALIDATED", "validate", "invalid_workflow_transition"),
        ("VALIDATED", "return", "OPEN"),
        ("VALIDATED", "publish", "PUBLISHED"),
        ("PUBLISHED", "submit", "invalid_workflow_transition"),
        ("PUBLISHED", "validate", "invalid_workflow_transition"),
        ("PUBLISHED", "return", "publication_irreversible"),
        ("PUBLISHED", "publish", "publication_irreversible"),
    ],
)
def test_every_transition(direction, classroom, sequence, complete, status, action, result):
    for step in PATHS[status]:
        assert STEPS[step](direction, classroom, sequence).status_code == 200
    events = GradeWorkflowEvent.objects.count()
    response = STEPS[action](direction, classroom, sequence)
    if result in PATHS:
        assert response.status_code == 200
        assert response.json()["summary"]["workflow_status"] == result
        assert GradeWorkflowEvent.objects.count() == events + 1
    else:
        assert (response.status_code, response.json()["code"]) == (409, result)
        assert GradeWorkflowEvent.objects.count() == events


def test_submission_lists_exactly_what_is_missing(
    direction, classroom, subject, sequence, complete
):
    english = make_subject(classroom, subject.teacher, "Anglais", coefficient=1)
    make_grade(complete[1], english, sequence, Decimal("10"))
    make_student(classroom, last_name="Parti", is_active=False)
    response = submit(direction, classroom, sequence)
    assert response.status_code == 409
    body = response.json()
    assert body["code"] == "incomplete_grades"
    assert body["missing_items"] == [
        {
            "subject": str(english.id),
            "subject_name": "Anglais",
            "teacher_name": str(english.teacher),
            "missing_count": 2,
            "total_students": 3,
            "missing_students": [
                {
                    "student_id": str(student.id),
                    "matricule": student.matricule,
                    "full_name": f"{student.last_name} Prénom",
                }
                for student in (complete[0], complete[2])
            ],
        }
    ]
    assert not ClassroomSequence.objects.exists()


def test_class_without_students_or_subjects(direction, school, sequence):
    empty = make_classroom(school, "Vide")
    response = submit(direction, empty, sequence)
    assert (response.status_code, response.json()["missing_items"]) == (409, [])


def test_late_student_blocks_validation_and_publication(direction, classroom, sequence, complete):
    submit(direction, classroom, sequence)
    late = make_student(classroom, last_name="Zang")
    refused = validate(direction, classroom, sequence)
    assert refused.json()["code"] == "incomplete_grades"
    assert refused.json()["missing_items"][0]["missing_students"][0]["student_id"] == str(late.id)
    late.is_active = False
    late.save()
    assert validate(direction, classroom, sequence).status_code == 200
    late.is_active = True
    late.save()
    assert publish(direction, classroom, sequence).json()["code"] == "incomplete_grades"
    assert send_back(direction, classroom, sequence).status_code == 200


def test_return_needs_a_comment(direction, classroom, sequence, complete):
    submit(direction, classroom, sequence)
    for comment in ("", "   ", "ab", "x" * 501, None):
        assert list(send_back(direction, classroom, sequence, comment).json()) == ["comment"]
    assert list(act(direction, "return", classroom, sequence).json()) == ["comment"]
    summary = send_back(direction, classroom, sequence, " Revoir Abena ").json()["summary"]
    assert summary["last_return_comment"] == "Revoir Abena"
    assert (summary["submitted_at"], summary["submitted_by_name"]) == (None, None)


@pytest.mark.parametrize("confirm", [False, None, "non"])
def test_publication_must_be_confirmed(direction, classroom, sequence, complete, confirm):
    submit(direction, classroom, sequence)
    validate(direction, classroom, sequence)
    refused = publish(direction, classroom, sequence, confirm)
    assert (refused.status_code, list(refused.json())) == (400, ["confirm_irreversible"])
    assert act(direction, "publish", classroom, sequence).status_code == 400
    assert not ReportCard.objects.exists()


def test_returned_grades_can_be_corrected(
    auth_client, direction, classroom, subject, sequence, complete
):
    teacher = auth_client(subject.teacher.user)
    lines = [line(complete[0], 13)]
    assert submit(teacher, classroom, sequence).status_code == 200
    for client in (teacher, direction):
        assert save(client, subject, sequence, lines).json()["code"] == "sequence_locked"
    send_back(direction, classroom, sequence)
    assert save(teacher, subject, sequence, lines).status_code == 200
    publish_all(direction, classroom, sequence)
    for client in (teacher, direction):
        assert save(client, subject, sequence, lines).json()["code"] == "sequence_locked"
    # Une autre séquence de la même classe reste ouverte.
    second = make_sequence(classroom.academic_year, 2)
    assert save(teacher, subject, second, lines).status_code == 200


def test_years(direction, school, classroom, sequence, complete):
    past = AcademicYearFactory(school=school, start_date="2025-09-01", end_date="2026-06-30")
    assert submit(direction, classroom, make_sequence(past)).status_code == 400
    submit(direction, classroom, sequence)
    AcademicYear.objects.update(is_active=False, is_archived=True)
    for action in (validate, send_back, publish):
        assert action(direction, classroom, sequence).json()["code"] == "year_archived"


def test_list(direction, school, classroom, subject, sequence, complete):
    second = make_sequence(classroom.academic_year, 2)
    other = make_classroom(school, "CP2")
    other_subject = make_subject(other)
    make_student(other)
    make_grade(make_student(other), other_subject, sequence, Decimal("9"))
    submit(direction, classroom, sequence)
    params = {"sequence": str(sequence.id)}
    first, last = direction.get(WORKFLOW, params).json()["results"]
    assert first.pop("submitted_at") and first.pop("submitted_by_name")
    year = classroom.academic_year
    assert first == {
        **target(classroom, sequence),
        "classroom_name": "CP1",
        "level_name": classroom.level.name,
        "sequence_number": 1,
        "trimester": 1,
        "academic_year": str(year.id),
        "academic_year_label": year.label,
        "is_year_archived": False,
        "workflow_status": "SUBMITTED",
        "total_subjects": 1,
        "completed_subjects": 1,
        "entered_grades": 3,
        "total_expected_grades": 3,
        "missing_grades": 0,
        "last_return_comment": None,
        "validated_by_name": None,
        "validated_at": None,
        "published_by_name": None,
        "published_at": None,
        "own_grades": False,
        "own_child": False,
    }
    assert (last["workflow_status"], last["completed_subjects"], last["missing_grades"]) == (
        "OPEN",
        0,
        1,
    )

    def count(**params):
        return len(direction.get(WORKFLOW, params).json()["results"])

    assert count(all_sequences="true") == 4
    assert count(all_sequences="true", status="SUBMITTED") == 1
    assert count(sequence=second.id, status="SUBMITTED") == 0
    assert count(classroom=other.id, sequence=sequence.id) == 1
    assert direction.get(WORKFLOW, {"status": "X"}).status_code == 400
    AcademicYear.objects.update(is_active=False)
    assert count() == 0


def test_detail_shows_the_ranking_and_history(direction, classroom, sequence, complete):
    submit(direction, classroom, sequence)
    send_back(direction, classroom, sequence, "Revoir")
    body = direction.get(f"{WORKFLOW}detail/", target(classroom, sequence)).json()
    assert [(s["last_name"], s["average"], s["rank"]) for s in body["students"]] == [
        ("Biyong", 15.0, 1),
        ("Abena", 12.0, 2),
        ("Fotso", 12.0, 2),
    ]
    assert body["students"][0]["appreciation"] == "Très bien"
    (row,) = body["subjects"]
    assert (row["entry_status"], row["class_average"], row["coefficient"]) == ("COMPLETE", 13.0, 4)
    assert [(e["action"], e["from_status"], e["to_status"]) for e in body["history"]] == [
        ("SUBMITTED", "OPEN", "SUBMITTED"),
        ("RETURNED", "SUBMITTED", "OPEN"),
    ]
    assert [e["comment"] for e in body["history"]] == [None, "Revoir"]
    assert direction.get(f"{WORKFLOW}detail/").status_code == 400


def test_SEC_02_audit(direction, classroom, sequence, complete):
    submit(direction, classroom, sequence)
    send_back(direction, classroom, sequence, "Motif confidentiel")
    publish_all(direction, classroom, sequence)
    logs = AuditLog.objects.filter(entity_type="ClassroomSequence").order_by("created_at")
    assert [(log.action, log.metadata["from"], log.metadata["to"]) for log in logs] == [
        ("submit_grades", "OPEN", "SUBMITTED"),
        ("return_grades", "SUBMITTED", "OPEN"),
        ("submit_grades", "OPEN", "SUBMITTED"),
        ("validate_grades", "SUBMITTED", "VALIDATED"),
        ("publish_grades", "VALIDATED", "PUBLISHED"),
    ]
    assert logs.last().metadata["report_cards"] == 3
    assert all("confidentiel" not in str(log.metadata) for log in logs)


def test_signals_follow_the_commit(
    direction, classroom, sequence, complete, django_capture_on_commit_callbacks
):
    received = []

    def listener(signal, classroom_sequence, **kwargs):
        received.append((signal, classroom_sequence.status))
        raise RuntimeError("un abonné en panne ne bloque rien")

    for signal in (grades_submitted, grades_published):
        signal.connect(listener)
    try:
        with django_capture_on_commit_callbacks(execute=True):
            publish_all(direction, classroom, sequence)
            assert received == []
            publish(direction, classroom, sequence)
    finally:
        for signal in (grades_submitted, grades_published):
            signal.disconnect(listener)
    assert [signal for signal, _ in received] == [grades_submitted, grades_published]


def test_queries_do_not_grow(
    direction, school, classroom, sequence, complete, django_assert_max_num_queries
):
    make_sequence(classroom.academic_year, 2)
    for number in range(6):
        extra = make_classroom(school, f"CE{number}")
        grade_class(make_subject(extra), sequence, [make_student(extra)], "12")
        publish_all(direction, extra, sequence)
    checks = (
        (WORKFLOW, {"all_sequences": "true"}, 14),
        (f"{WORKFLOW}detail/", target(classroom, sequence), 20),
        (CARDS, {}, 8),
    )
    for url, params, limit in checks:
        with django_assert_max_num_queries(limit):
            assert direction.get(url, params).status_code == 200
    assert Grade.objects.count() == 9
