"""Un enseignant de plusieurs écoles travaille dans une seule à la fois."""

import uuid

import pytest

from apps.accounts.models import SchoolAccess
from apps.grades.models import Grade
from tests.academics.student_helpers import make_student
from tests.communications.schools_helpers import client_of, second_school
from tests.factories import SchoolFactory, SequenceFactory, SubjectFactory, UserFactory
from tests.finance.salary_helpers import MINE, pay_salary
from tests.finance.salary_helpers import TEACHERS as SALARIES
from tests.grades.grade_helpers import line, save

from .student_helpers import make_classroom
from .teacher_school_helpers import SCHOOLS, TEACHERS, USERS, teach

pytestmark = [pytest.mark.django_db, pytest.mark.usefixtures("enforced")]
CLASSROOMS = "/api/academics/classrooms/"
SUBJECTS = "/api/subjects/"
DASHBOARD = "/api/dashboards/teacher/"


@pytest.fixture
def home(school):
    return make_classroom(school, "CP1")


@pytest.fixture
def elsewhere():
    """Seconde école, sa direction et sa classe."""
    return second_school(name="Horizon", city="Kribi")


@pytest.fixture
def user(school, home, elsewhere):
    user = UserFactory(school=school, role="TEACHER")
    teach(user, home, monthly_salary=90_000)
    teach(user, elsewhere[2], monthly_salary=120_000)
    return user


@pytest.fixture
def direction(school):
    return client_of(UserFactory(school=school, role="SCHOOL_ADMIN"))


def names(response):
    body = response.json()
    return {row["name"] for row in (body["results"] if isinstance(body, dict) else body)}


def test_list_of_schools(user, school, elsewhere):
    make_classroom(elsewhere[0], "CE1")
    body = client_of(user).get(SCHOOLS).json()
    assert body["requests"] == []
    assert [(row["name"], row["classrooms"]) for row in body["results"]] == [
        (school.name, ["CP1"]),
        ("Horizon", ["CM2"]),
    ]
    assert body["results"][1] == {
        "id": str(elsewhere[0].pk),
        "name": "Horizon",
        "city": "Kribi",
        "currency": elsewhere[0].currency,
        "timezone": elsewhere[0].timezone,
        "classrooms": ["CM2"],
    }


def test_classes_of_past_years_are_left_out(user, home):
    home.academic_year.is_active = False
    home.academic_year.save()
    results = client_of(user).get(SCHOOLS).json()["results"]
    assert [row["classrooms"] for row in results] == [[], ["CM2"]]


def test_queries_do_not_grow_with_schools(user, django_assert_max_num_queries):
    client = client_of(user)
    client.get(SCHOOLS)
    for _ in range(3):
        teach(user, second_school()[2])
    with django_assert_max_num_queries(12):
        assert len(client.get(SCHOOLS).json()["results"]) == 5


@pytest.mark.parametrize("role", ["SCHOOL_ADMIN", "CASHIER", "PARENT"])
def test_other_roles_are_refused(school, role):
    client = client_of(UserFactory(school=school, role=role))
    assert client.get(SCHOOLS).status_code == 403


def test_every_page_is_limited_to_the_chosen_school(user, school, home, elsewhere):
    for chosen, expected in ((None, home), (school, home), (elsewhere[0], elsewhere[2])):
        client = client_of(user, chosen)
        assert names(client.get(CLASSROOMS)) == {expected.name}
        subjects = client.get(SUBJECTS).json()["results"]
        assert {row["classroom"] for row in subjects} == {str(expected.pk)}
        teachers = client.get(TEACHERS).json()["results"]
        assert {row["school"] for row in teachers} == {str(expected.school_id)}
        dashboard = client.get(DASHBOARD)
        other = elsewhere[2] if expected is home else home
        assert dashboard.status_code == 200 and str(other.pk) not in dashboard.content.decode()


def test_an_object_of_the_other_school_does_not_exist(user, school, elsewhere):
    student = make_student(elsewhere[2])
    path = f"/api/students/{student.pk}/"
    assert client_of(user, elsewhere[0]).get(path).status_code == 200
    assert client_of(user, school).get(path).status_code == 404


def test_unknown_cut_and_pending_schools_answer_alike(user, elsewhere):
    pending, cut = SchoolFactory(), elsewhere[0]
    SchoolAccess.objects.create(user=user, school=pending, status="PENDING")
    SchoolAccess.objects.filter(user=user, school=cut).update(is_active=False)
    unlinked = SchoolFactory()
    answers = []
    for school_id in (pending.pk, cut.pk, unlinked.pk, uuid.uuid4(), "x"):
        client = client_of(user)
        answers.append(client.get(CLASSROOMS, headers={"X-School-Id": str(school_id)}))
        # L'école ouverte vient d'être retirée : le choix reste possible.
        listed = client.get(SCHOOLS, headers={"X-School-Id": str(school_id)})
        assert len(listed.json()["results"]) == 1
    assert {(item.status_code, str(item.json())) for item in answers} == {
        (404, "{'detail': 'École introuvable.'}")
    }


def test_grades_are_saved_in_the_school_of_the_grid(user, school, elsewhere):
    classroom = elsewhere[2]
    student = make_student(classroom)
    subject = classroom.subjects.get()
    sequence = SequenceFactory(academic_year=classroom.academic_year)
    lines = [line(student, 14)]
    assert save(client_of(user, school), subject, sequence, lines).status_code == 404
    response = save(client_of(user, elsewhere[0]), subject, sequence, lines)
    assert response.status_code == 200, response.json()
    grade = Grade.objects.get()
    assert (grade.school_id, grade.entered_by) == (elsewhere[0].pk, user)
    grade.full_clean()


def test_a_colleague_subject_stays_locked(user, elsewhere):
    """Enseigner dans la classe ne suffit pas à écrire les notes d'un collègue ailleurs."""
    foreign = SubjectFactory(classroom=make_classroom(elsewhere[0], "CE2"))
    rows = client_of(user, elsewhere[0]).get(SUBJECTS).json()["results"]
    assert str(foreign.pk) not in {row["id"] for row in rows}


def test_salaries_stay_separate(user, school, direction, elsewhere):
    for client, amount in ((direction, 90_000), (elsewhere[1], 120_000)):
        (row,) = client.get(SALARIES).json()["results"]
        assert str(amount) in str(row)
    record = user.teacher_profiles.get(school=elsewhere[0])
    assert pay_salary(direction, record).status_code in (400, 404)
    assert pay_salary(elsewhere[1], record).status_code == 201
    assert client_of(user, school).get(MINE).json()["count"] == 0
    assert client_of(user, elsewhere[0]).get(MINE).json()["count"] == 1


def test_a_school_cuts_only_its_own_access(user, school, direction, elsewhere):
    client = client_of(user)
    record = user.teacher_profiles.get(school=elsewhere[0])
    changes = {"is_active": False, "deactivate_account": True}
    body = elsewhere[1].patch(f"{TEACHERS}{record.pk}/", changes, format="json").json()
    assert body["account_is_active"] is False
    assert [row["name"] for row in client.get(SCHOOLS).json()["results"]] == [school.name]
    # L'autre école ne voit aucune différence.
    (mine,) = direction.get(TEACHERS).json()["results"]
    assert mine["account_is_active"] is True
    assert direction.get(f"{USERS}{user.pk}/").json()["is_active"] is True


def test_the_school_that_created_the_account_cuts_only_its_own(user, direction, elsewhere):
    assert direction.post(f"{USERS}{user.pk}/deactivate/").json()["is_active"] is False
    client = client_of(user)
    assert [row["name"] for row in client.get(SCHOOLS).json()["results"]] == ["Horizon"]
    assert names(client.get(CLASSROOMS)) == {"CM2"}
    (row,) = elsewhere[1].get(TEACHERS).json()["results"]
    assert row["account_is_active"] is True


def test_deletion_ignores_grades_of_other_schools(user, school, direction, elsewhere):
    """Un refus dirait à cette école que l'enseignant note ailleurs."""
    classroom = elsewhere[2]
    sequence = SequenceFactory(academic_year=classroom.academic_year)
    lines = [line(make_student(classroom), 9)]
    save(client_of(user, elsewhere[0]), classroom.subjects.get(), sequence, lines)
    assert Grade.objects.filter(entered_by=user).count() == 1
    record = user.teacher_profiles.get(school=school)
    record.subjects.all().delete()
    record.classroom_teachers.all().delete()
    assert direction.delete(f"{TEACHERS}{record.pk}/").status_code == 204
