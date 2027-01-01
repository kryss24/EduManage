"""Enfants, résultats publiés, pension et profil."""

import datetime

import pytest

from apps.accounts.models import User
from apps.core.models import AuditLog
from apps.grades.models import ReportCardLine
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import AcademicYearFactory, EnrollmentFactory, StudentGuardianFactory
from tests.finance.payment_helpers import cancel, make_config, pay
from tests.grades.grade_helpers import make_sequence, make_subject, make_teacher
from tests.grades.workflow_helpers import grade_class, publish, publish_all, submit, validate

from .helpers import CHILDREN, PROFILE, of_child, set_settings

pytestmark = pytest.mark.django_db


def add_child(user, classroom, **fields):
    student = make_student(classroom, **fields)
    StudentGuardianFactory(student=student, guardian=user.guardian_profiles.get())
    return student


def test_children_list(parent, parent_user, school, child, classroom, subject):
    english = make_teacher(classroom, "EN")
    second = add_child(parent_user, make_classroom(school, "CE1"), first_name="Zoé")
    rows = parent.get(CHILDREN).json()["results"]
    assert {row["student_id"] for row in rows} == {str(child.id), str(second.id)}
    row = next(row for row in rows if row["student_id"] == str(child.id))
    assert row == {
        "student_id": str(child.id),
        "school": str(school.id),
        "school_name": school.name,
        "matricule": child.matricule,
        "first_name": child.first_name,
        "last_name": "Abena",
        "classroom": str(classroom.id),
        "classroom_name": "CP1",
        "academic_year": str(classroom.academic_year_id),
        "academic_year_label": classroom.academic_year.label,
        "fr_teacher_name": str(subject.teacher),
        "en_teacher_name": str(english),
    }


def test_a_child_not_enrolled_this_year(parent, child, school):
    """Sans inscription active : la classe la plus récente, sinon aucune."""
    old = AcademicYearFactory(
        school=school, label="2025-2026", start_date="2025-09-01", end_date="2026-06-30"
    )
    past = make_classroom(school, "SIL", year=old)
    EnrollmentFactory(classroom=past, student=child)
    assert parent.get(CHILDREN).json()["results"][0]["classroom_name"] == "CP1"
    child.enrollments.exclude(classroom=past).delete()
    assert parent.get(CHILDREN).json()["results"][0]["classroom_name"] == "SIL"
    child.enrollments.all().delete()
    row = parent.get(CHILDREN).json()["results"][0]
    assert (row["classroom"], row["classroom_name"]) == (None, "Non inscrit")
    for page in ("overview", "results", "tuition"):
        body = of_child(parent, child, page).json()
        assert body["child"]["academic_year"] is None
    assert body["overall_status"] == "UNCONFIGURED"


def test_published_results(parent, child, published, sequence, subject):
    body = of_child(parent, child, "results").json()
    expected = {"id": str(sequence.id), "number": 1, "trimester": 1, "is_published": True}
    assert body["sequences"] == [expected]
    assert body["selected_sequence"] == expected
    assert (body["is_published"], body["overall_average"], body["class_average"]) == (True, 12, 13)
    assert (body["rank"], body["class_size"], body["appreciation"]) == (2, 3, "Bien")
    assert body["subjects"] == [
        {
            "subject_id": str(subject.id),
            "subject_name": "Mathématiques",
            "coefficient": 4,
            "teacher_name": str(subject.teacher),
            "value": 12.0,
            "class_average": 13.0,
            "appreciation": "Bien",
        }
    ]
    point = {"sequence_id": str(sequence.id), "sequence_number": 1, "label": "Séq. 1"}
    assert body["evolution"] == [{**point, "average": 12.0}]
    assert "pdf" not in str(body).lower()


def test_the_school_can_hide_rank_and_class_average(parent, child, school, published):
    set_settings(school, parents_see_rank=False, parents_see_class_average=False)
    for page in ("results", "overview"):
        body = of_child(parent, child, page).json()
        assert (body["rank"], body["class_average"], body["overall_average"]) == (None, None, 12)
    line = of_child(parent, child, "results").json()["subjects"][0]
    assert (line["class_average"], line["value"]) == (None, 12.0)


def test_results_stay_as_published(parent, child, school, published, subject):
    before = of_child(parent, child, "results").json()
    set_settings(school, appreciation_bands=[{"min": 0, "label": "Autre"}], pass_threshold=15)
    type(subject).objects.filter(pk=subject.pk).update(name="Calcul", coefficient=1)
    assert of_child(parent, child, "results").json() == before


def test_line_published_before_appreciations(parent, child, published):
    ReportCardLine.objects.update(appreciation="")
    assert of_child(parent, child, "results").json()["subjects"][0]["appreciation"] is None


def test_an_unpublished_sequence_is_absent(
    parent, child, direction, classroom, subject, sequence, published
):
    """Notes saisies, soumises puis validées : rien n'en parle au parent."""
    second = make_sequence(classroom.academic_year, 2)
    grade_class(subject, second, published, "3.25", "4", "5")
    before = of_child(parent, child, "results").json()
    for step in (lambda *a: None, submit, validate):
        step(direction, classroom, second)
        for page in ("results", "overview"):
            response = of_child(parent, child, page, sequence=str(second.id))
            assert str(second.id) not in response.content.decode()
            assert "3.25" not in response.content.decode()
        assert of_child(parent, child, "results", sequence=str(second.id)).json() == before
    assert publish(direction, classroom, second).status_code == 200
    body = of_child(parent, child, "results").json()
    assert body["selected_sequence"]["number"] == 2  # la dernière publiée
    assert [point["average"] for point in body["evolution"]] == [12.0, 3.25]
    first = of_child(parent, child, "results", sequence=str(sequence.id)).json()
    assert first["overall_average"] == 12.0


def test_nothing_published(parent, child, complete):
    body = of_child(parent, child, "results").json()
    assert (body["is_published"], body["selected_sequence"], body["sequences"]) == (False, None, [])
    assert (body["overall_average"], body["rank"], body["subjects"]) == (None, None, [])
    assert of_child(parent, child, "results", sequence="1 OR 1=1").status_code == 400


def test_overview(parent, child, classroom, published):
    make_config(classroom)
    body = of_child(parent, child, "overview").json()
    assert [grade["value"] for grade in body["recent_grades"]] == [12.0]
    assert "class_average" not in body["recent_grades"][0]
    summary = body["tuition_summary"]
    assert (summary["total_due"], summary["total_paid"]) == (150_000, 0)
    assert summary["next_installment"] == {
        "label": "Inscription",
        "due_date": "2026-09-15",
        "remaining_amount": 50_000,
    }


def test_tuition_and_receipts(parent, other_parent, direction, child, classroom):
    installments = make_config(classroom)
    kept = pay(direction, child, installments[0], 20_000, note="note interne").json()
    pay(direction, child, installments[0], 30_000)
    removed = pay(direction, child, installments[1], 10_000).json()
    cancel(direction, removed["id"], "motif interne")
    response = of_child(parent, child, "tuition")
    body = response.json()
    assert (body["total_due"], body["total_paid"], body["total_remaining"]) == (
        150_000,
        50_000,
        100_000,
    )
    assert [item["status"] for item in body["installments"]][0] == "PAID"
    assert body["next_installment"]["label"] == "Tranche 1"
    assert [item["status"] for item in body["payments"]].count("CANCELLED") == 1
    assert "interne" not in response.content.decode()
    row = next(item for item in body["payments"] if item["id"] == kept["id"])
    assert row["receipt_number"] == kept["receipt_number"]
    pdf = {"Accept": "application/pdf"}
    assert parent.get(row["receipt_url"], headers=pdf).status_code == 200
    assert other_parent.get(row["receipt_url"], headers=pdf).status_code == 404


def test_queries_do_not_depend_on_the_number_of_children(
    parent, parent_user, school, child, published, django_assert_max_num_queries
):
    for number in range(5):
        add_child(parent_user, make_classroom(school, f"CE{number}"))
    with django_assert_max_num_queries(7):
        assert len(parent.get(CHILDREN).json()["results"]) == 6
    with django_assert_max_num_queries(16):
        of_child(parent, child, "overview")


def test_results_queries_do_not_depend_on_sequences(
    parent, direction, child, classroom, subject, published, django_assert_max_num_queries
):
    for number in range(2, 5):
        sequence = make_sequence(classroom.academic_year, number)
        grade_class(subject, sequence, published, "10", "11", "12")
        publish_all(direction, classroom, sequence)
    make_subject(classroom, subject.teacher, "Sciences")
    # Dont une pour les tableaux d'honneur et trois pour les années de l'enfant
    with django_assert_max_num_queries(14):
        assert len(of_child(parent, child, "results").json()["evolution"]) == 4


def test_profile(parent, parent_user):
    body = parent.get(PROFILE).json()
    assert body == {
        "id": str(parent_user.id),
        "first_name": parent_user.first_name,
        "last_name": parent_user.last_name,
        "email": parent_user.email,
        "phone": parent_user.phone,
        "children_count": 1,
    }
    changes = {"first_name": " Claire ", "last_name": "Ndongo", "phone": "+237 677889900"}
    response = parent.patch(PROFILE, changes, format="json")
    assert response.status_code == 200
    assert response.json()["first_name"] == "Claire"
    log = AuditLog.objects.get(action="update_own_profile")
    assert log.metadata == {"fields": ["first_name", "last_name", "phone"]}


def test_profile_does_not_change_the_school_record(parent, parent_user):
    """Le téléphone de la fiche tuteur sert à rattacher les élèves : un parent ne
    peut pas prendre celui d'une autre famille."""
    before = parent_user.guardian_profiles.get().phone
    parent.patch(PROFILE, {"phone": "+237 699999999"}, format="json")
    assert parent_user.guardian_profiles.get().phone == before


def test_profile_refuses_other_fields(parent, parent_user):
    before = User.objects.values().get(pk=parent_user.pk)
    forged = {
        "email": "autre@ecole.test",
        "role": "SCHOOL_ADMIN",
        "school": None,
        "is_staff": True,
        "is_active": False,
        "password": "x",
        "children_count": 9,
    }
    assert parent.patch(PROFILE, forged, format="json").status_code == 200
    assert User.objects.values().get(pk=parent_user.pk) == before
    for bad in ({"phone": "abc"}, {"first_name": ""}, {"last_name": "x" * 151}):
        assert parent.patch(PROFILE, bad, format="json").status_code == 400


def test_a_child_who_left_stays_readable(parent, child, published):
    child.is_active = False
    child.save()
    assert of_child(parent, child, "results").json()["overall_average"] == 12.0
    assert datetime.date.fromisoformat(of_child(parent, child, "tuition").json()["reference_date"])
