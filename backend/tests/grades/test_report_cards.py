"""Bulletins : contenu, gel, publication atomique et simultanée."""

from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction

from apps.grades.models import ClassroomSequence, GradeWorkflowEvent, ReportCard, ReportCardLine
from apps.tenants.models import SchoolSettings
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import SchoolFactory, UserFactory
from tests.finance.test_payment_concurrency import client_for, run_together

from .grade_helpers import (
    RECORDS,
    STATUSES,
    line,
    make_grade,
    make_sequence,
    make_subject,
    make_teacher,
    save,
)
from .workflow_helpers import (
    CARDS,
    WORKFLOW,
    grade_class,
    publish,
    publish_all,
    submit,
    target,
    validate,
)

pytestmark = pytest.mark.django_db


@pytest.fixture
def published(direction, classroom, subject, sequence, students):
    """Maths (4) et Anglais (1) : Abena 12, Biyong 15, Fotso 12."""
    english = make_subject(classroom, subject.teacher, "Anglais", coefficient=1)
    grade_class(subject, sequence, students, "12", "15", "12.5")
    grade_class(english, sequence, students, "12", "15", "10")
    publish_all(direction, classroom, sequence)
    return english


def test_report_card_content(direction, classroom, subject, sequence, students, published):
    body = direction.get(CARDS, {"student": students[2].id}).json()
    (card,) = body["results"]
    assert card.pop("published_at")
    year = classroom.academic_year
    assert card == {
        "id": str(ReportCard.objects.get(student=students[2]).id),
        "student": str(students[2].id),
        "student_matricule": students[2].matricule,
        "student_name": "Fotso Prénom",
        "classroom": str(classroom.id),
        "classroom_name": "CP1",
        "sequence": str(sequence.id),
        "sequence_number": 1,
        "trimester": 1,
        "academic_year": str(year.id),
        "academic_year_label": year.label,
        "average": 12.0,
        "class_average": 13.0,
        "rank": 2,
        "class_size": 3,
        "appreciation": "Bien",
        "pass_threshold": 10.0,
        "pass_status": "PASS",
    }
    detail = direction.get(f"{CARDS}{card['id']}/").json()
    assert detail["lines"] == [
        {
            "subject": str(item.id),
            "subject_name": item.name,
            "teacher_name": str(subject.teacher),
            "coefficient": item.coefficient,
            "value": value,
            "class_average": average,
        }
        for item, value, average in ((published, 10.0, 12.33), (subject, 12.5, 13.17))
    ]


def test_list_filters(auth_client, direction, school, classroom, sequence, students, published):
    second = make_sequence(classroom.academic_year, 2)

    def names(**params):
        return [
            c["student_name"].split()[0] for c in direction.get(CARDS, params).json()["results"]
        ]

    assert names() == ["Biyong", "Abena", "Fotso"]
    assert names(ordering="student__last_name") == ["Abena", "Biyong", "Fotso"]
    assert names(search="biyong") == ["Biyong"]
    assert names(search="' OR 1=1 --") == names(sequence=second.id) == []
    assert len(names(classroom=classroom.id, academic_year=classroom.academic_year_id)) == 3
    assert direction.get(CARDS, {"ordering": "student__photo"}).status_code == 400
    assert direction.delete(f"{CARDS}{ReportCard.objects.first().id}/").status_code == 405
    # Un enseignant ne voit que les bulletins de ses classes.
    colleague = auth_client(make_teacher(make_classroom(school, "CP2")).user)
    assert colleague.get(CARDS).json()["count"] == 0


def everything(client, classroom, sequence, students):
    """Toutes les réponses où paraissent des résultats publiés."""
    one = {"sequence": str(sequence.id)}
    grades = client.get(f"/api/students/{students[0].id}/grades/", one).json()
    records = client.get(RECORDS, one).json()
    records["summary"].pop("pass_threshold")  # la valeur actuelle, annoncée comme telle
    return {
        "cards": client.get(CARDS).json(),
        "lines": [client.get(f"{CARDS}{c.id}/").json() for c in ReportCard.objects.all()],
        "detail": client.get(f"{WORKFLOW}detail/", target(classroom, sequence)).json(),
        "summary": client.get(f"/api/classrooms/{classroom.id}/grades-summary/", one).json(),
        "statuses": client.get(STATUSES, one).json(),
        "student": grades,
        "records": records,
    }


def test_nothing_published_ever_changes(
    direction, school, classroom, subject, sequence, students, published
):
    before = everything(direction, classroom, sequence, students)
    assert before["summary"]["average_is_provisional"] is False
    assert before["student"]["average_is_provisional"] is False

    # Tout ce que l'école peut modifier ensuite.
    assert save(direction, subject, sequence, [line(students[0], 20)]).status_code == 409
    url = f"/api/subjects/{subject.id}/"
    changed = direction.patch(url, {"coefficient": 9, "name": "Calcul"}, format="json")
    assert changed.status_code == 200
    SchoolSettings.objects.create(
        school=school,
        pass_threshold=Decimal("14"),
        appreciation_bands=[{"min": 0, "label": "Autre barème"}],
    )
    students[1].is_active = False
    students[1].save()
    assert everything(direction, classroom, sequence, students) == before

    # La séquence suivante, elle, suit les nouvelles règles.
    second = make_sequence(classroom.academic_year, 2)
    present = [students[0], students[2]]
    grade_class(subject, second, present, "12", "10")
    grade_class(published, second, present, "2", "10")
    publish_all(direction, classroom, second)
    card = ReportCard.objects.get(student=students[0], sequence=second)
    assert (card.average, card.rank, card.class_size) == (Decimal("11.00"), 1, 2)
    assert (card.appreciation, card.pass_threshold) == ("Autre barème", Decimal("14"))
    # Et l'historique d'un élève mélange les deux sans les confondre.
    mixed = direction.get(f"/api/students/{students[0].id}/grades/").json()
    assert [
        (g["sequence_number"], g["subject_name"], g["coefficient"]) for g in mixed["grades"]
    ] == [
        (1, "Anglais", 1),
        (1, "Mathématiques", 4),
        (2, "Anglais", 1),
        (2, "Calcul", 9),
    ]
    assert [p["average"] for p in mixed["evolution"]] == [12.0, 11.0]


def test_newcomer_has_no_published_result(direction, classroom, sequence, published):
    make_student(classroom, last_name="Zang")
    url = f"/api/classrooms/{classroom.id}/grades-summary/"
    rows = direction.get(url, {"sequence": str(sequence.id)}).json()["students"]
    assert len(rows) == 4
    assert (rows[-1]["last_name"], rows[-1]["average"], rows[-1]["rank"]) == ("Zang", None, None)


@pytest.mark.parametrize(
    ("value", "label"),
    [
        ("16", "Excellent"),
        ("15.75", "Très bien"),
        ("14", "Très bien"),
        ("12", "Bien"),
        ("10", "Assez bien"),
        ("9.75", "Passable"),
        ("8", "Passable"),
        ("7.75", "Insuffisant"),
        ("0", "Insuffisant"),
    ],
)
def test_appreciation_boundaries(direction, classroom, subject, sequence, value, label):
    make_grade(make_student(classroom), subject, sequence, Decimal(value))
    publish_all(direction, classroom, sequence)
    assert ReportCard.objects.get().appreciation == label


def test_failed_publication_leaves_nothing(direction, classroom, sequence, complete, monkeypatch):
    submit(direction, classroom, sequence)
    validate(direction, classroom, sequence)

    def fail(*args, **kwargs):
        assert ReportCard.objects.count() == 3  # panne après les bulletins
        raise RuntimeError("panne")

    with monkeypatch.context() as patch:
        patch.setattr(ReportCardLine.objects, "bulk_create", fail)
        assert publish(direction, classroom, sequence).status_code == 500
    assert ClassroomSequence.objects.get().status == "VALIDATED"
    assert not ReportCard.objects.exists()
    assert not GradeWorkflowEvent.objects.filter(action="PUBLISHED").exists()
    assert publish(direction, classroom, sequence).status_code == 200


def test_records_are_immutable(published):
    for item in (
        ReportCard.objects.first(),
        ReportCardLine.objects.first(),
        GradeWorkflowEvent.objects.first(),
    ):
        with pytest.raises(ValidationError):
            item.save()
        with pytest.raises(ValidationError):
            item.delete()


def test_database_refuses_invalid_rows(published):
    card = ReportCard.objects.filter(rank=2).first()
    for wrong in ({"rank": 0}, {"rank": 4}, {"average": Decimal("20.01")}):
        with pytest.raises(IntegrityError), transaction.atomic():
            ReportCard.objects.filter(pk=card.pk).update(**wrong)
    with pytest.raises(IntegrityError), transaction.atomic():
        ClassroomSequence.objects.update(status="OPEN")


def scene():
    school = SchoolFactory()
    user = UserFactory(school=school)
    classroom = make_classroom(school)
    subject = make_subject(classroom)
    sequence = make_sequence(classroom.academic_year)
    students = [make_student(classroom), make_student(classroom)]
    grade_class(subject, sequence, students, "12", "9")
    return user, classroom, subject, sequence, students


@pytest.mark.django_db(transaction=True)
def test_only_one_of_two_simultaneous_publications_succeeds():
    user, classroom, _, sequence, _ = scene()
    submit(client_for(user), classroom, sequence)
    validate(client_for(user), classroom, sequence)
    call = lambda: publish(client_for(user), classroom, sequence)  # noqa: E731
    responses = run_together(call, call, call)
    assert sorted(r.status_code for r in responses) == [200, 409, 409]
    assert ReportCard.objects.count() == 2


@pytest.mark.django_db(transaction=True)
def test_erasing_a_grade_during_the_submission():
    """Soit la note est effacée et rien n'est soumis, soit l'inverse."""
    user, classroom, subject, sequence, students = scene()
    erased, submitted = run_together(
        lambda: save(client_for(user), subject, sequence, [line(students[0], None)]),
        lambda: submit(client_for(user), classroom, sequence),
    )
    assert (erased.status_code, submitted.status_code) in ((200, 409), (409, 200))
