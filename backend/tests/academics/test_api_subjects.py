"""API des matières : droits, règles, ajout groupé et audit."""

import pytest

from apps.academics.models import Subject
from apps.core.models import AuditLog
from tests.factories import (
    AcademicYearFactory,
    ClassroomTeacherFactory,
    GradeFactory,
    SubjectFactory,
    TeacherFactory,
    UserFactory,
)

from .student_helpers import make_classroom

pytestmark = pytest.mark.django_db
URL = "/api/subjects/"


@pytest.fixture
def classroom(school):
    return make_classroom(school)


@pytest.fixture
def teacher(classroom):
    return ClassroomTeacherFactory(classroom=classroom).teacher


@pytest.fixture
def direction(auth_client, school):
    return auth_client(UserFactory(school=school))


def item(teacher, name="Mathématiques", coefficient=3):
    return {"name": name, "coefficient": coefficient, "teacher": str(teacher.id)}


def create(client, classroom, teacher, **fields):
    data = {"classroom": str(classroom.id), **item(teacher), **fields}
    return client.post(URL, data, format="json")


def bulk(client, classroom, items):
    data = {"classroom": str(classroom.id), "items": items}
    return client.post(f"{URL}bulk/", data, format="json")


def patch(client, subject, **fields):
    return client.patch(f"{URL}{subject.id}/", fields, format="json")


@pytest.mark.parametrize(
    ("role", "read", "write"),
    [
        ("SCHOOL_ADMIN", 200, [201, 201, 200, 204]),
        ("TEACHER", 200, [403] * 4),
        ("PARENT", 403, [403] * 4),
        ("CASHIER", 403, [403] * 4),
    ],
)
def test_access_by_role(auth_client, school, classroom, teacher, role, read, write):
    subject = SubjectFactory(classroom=classroom, teacher=teacher)
    client = auth_client(UserFactory(school=school, role=role))
    assert client.get(URL).status_code == read
    assert [
        create(client, classroom, teacher).status_code,
        bulk(client, classroom, [item(teacher, "Lecture")]).status_code,
        patch(client, subject, coefficient=5).status_code,
        client.delete(f"{URL}{subject.id}/").status_code,
    ] == write


def test_teacher_sees_subjects_of_own_classes_and_which_are_theirs(auth_client, school, classroom):
    user = UserFactory(school=school, role="TEACHER")
    me = TeacherFactory(school=school, user=user)
    ClassroomTeacherFactory(classroom=classroom, teacher=me)
    colleague = ClassroomTeacherFactory(classroom=classroom, section="EN").teacher
    SubjectFactory(classroom=classroom, teacher=me, name="Lecture")
    SubjectFactory(classroom=classroom, teacher=colleague, name="Reading")
    hidden = SubjectFactory(classroom=make_classroom(school, "CP2"))
    client = auth_client(user)
    shown = {s["name"]: s["is_mine"] for s in client.get(URL).json()["results"]}
    assert shown == {"Lecture": True, "Reading": False}
    assert client.get(f"{URL}{hidden.id}/").status_code == 404


def test_filters_and_ordering(direction, school, classroom, teacher):
    SubjectFactory(classroom=classroom, teacher=teacher, name="Lecture", coefficient=1)
    SubjectFactory(classroom=make_classroom(school, "CP2"), name="Sciences", coefficient=4)

    def names(query):
        return [s["name"] for s in direction.get(f"{URL}?{query}").json()["results"]]

    assert names("") == ["Lecture", "Sciences"]
    assert names("ordering=-coefficient") == ["Sciences", "Lecture"]
    assert names(f"classroom={classroom.id}") == ["Lecture"]
    assert names(f"teacher={teacher.id}") == ["Lecture"]
    assert names(f"academic_year={classroom.academic_year_id}") == ["Lecture", "Sciences"]
    assert names("search=scien") == ["Sciences"]
    assert direction.get(f"{URL}?ordering=teacher").status_code == 400


def test_list_does_not_grow_queries(direction, classroom, teacher, django_assert_max_num_queries):
    SubjectFactory.create_batch(15, classroom=classroom, teacher=teacher)
    with django_assert_max_num_queries(5):
        assert direction.get(URL).json()["count"] == 15


def test_create(direction, classroom, teacher):
    body = create(direction, classroom, teacher, school="x").json()
    assert (body["classroom_name"], body["teacher_section"]) == ("CP1", "FR")
    assert body["teacher_name"] == str(teacher)
    assert body["coefficient"] == 3
    log = AuditLog.objects.get(action="create_subject")
    assert log.metadata["coefficient"] == 3


def test_refused_creations(direction, school, other_school, classroom, teacher):
    for coefficient in (0, -1, 1.5, "abc", None):
        refused = create(direction, classroom, teacher, coefficient=coefficient)
        assert (refused.status_code, list(refused.json())) == (400, ["coefficient"])
    unassigned = create(direction, classroom, TeacherFactory(school=school))
    assert unassigned.json() == {"teacher": ["L'enseignant doit être affecté à cette classe."]}
    assert "teacher" in create(direction, classroom, TeacherFactory(school=other_school)).json()
    assert "classroom" in create(direction, make_classroom(other_school), teacher).json()
    create(direction, classroom, teacher)
    duplicate = create(direction, classroom, teacher, name=" mathématiques ")
    assert (duplicate.status_code, duplicate.json()["code"]) == (409, "subject_already_exists")
    teacher.is_active = False
    teacher.save()
    assert "teacher" in create(direction, classroom, teacher, name="Lecture").json()


def test_bulk_creates_everything(direction, classroom, teacher):
    english = ClassroomTeacherFactory(classroom=classroom, section="EN").teacher
    response = bulk(direction, classroom, [item(teacher), item(english, "English")])
    assert response.status_code == 201
    assert response.json()["count"] == 2
    assert [s["name"] for s in response.json()["created"]] == ["Mathématiques", "English"]


def test_bulk_error_on_line_3_creates_nothing(direction, school, classroom, teacher):
    good = [item(teacher, "Lecture"), item(teacher, "Sciences")]
    stranger = TeacherFactory(school=school)

    invalid = bulk(direction, classroom, [*good, item(teacher, coefficient=0)])
    assert invalid.status_code == 400
    assert invalid.json()["items"][0].startswith("Ligne 3 (Coefficient) :")

    unassigned = bulk(direction, classroom, [*good, item(stranger)])
    assert unassigned.status_code == 400
    assert unassigned.json()["items"][0].startswith("Ligne 3 : L'enseignant")

    duplicate = bulk(direction, classroom, [*good, item(teacher, "LECTURE")])
    assert (duplicate.status_code, duplicate.json()["code"]) == (409, "subject_already_exists")
    assert duplicate.json()["detail"].startswith("Ligne 3 :")

    assert not Subject.objects.exists()
    assert not AuditLog.objects.filter(action="create_subject").exists()


def test_bulk_size_is_limited(direction, classroom, teacher):
    assert "items" in bulk(direction, classroom, []).json()
    too_many = [item(teacher, f"M{n}") for n in range(51)]
    assert bulk(direction, classroom, too_many).status_code == 400


def test_coefficient_change_is_audited(direction, school, classroom, teacher):
    subject = SubjectFactory(classroom=classroom, teacher=teacher, coefficient=2)
    assert patch(direction, subject, coefficient=5, name=subject.name).json()["coefficient"] == 5
    log = AuditLog.objects.get(action="update_subject")
    assert log.metadata == {"coefficient": {"old": 2, "new": 5}}
    patch(direction, subject, coefficient=5)
    assert AuditLog.objects.filter(action="update_subject").count() == 1


def test_update_rules(direction, school, classroom, teacher):
    subject = SubjectFactory(classroom=classroom, teacher=teacher, name="Lecture")
    SubjectFactory(classroom=classroom, teacher=teacher, name="Sciences")
    assert patch(direction, subject, name="LECTURE").json()["name"] == "LECTURE"
    assert patch(direction, subject, name="sciences").status_code == 409
    assert (
        "teacher" in patch(direction, subject, teacher=str(TeacherFactory(school=school).id)).json()
    )
    moved = patch(direction, subject, classroom=str(make_classroom(school, "CP2").id))
    assert "classroom" in moved.json()
    english = ClassroomTeacherFactory(classroom=classroom, section="EN").teacher
    assert patch(direction, subject, teacher=str(english.id)).json()["teacher_section"] == "EN"


def test_subject_with_grades_cannot_be_deleted(direction, school, classroom, teacher):
    subject = SubjectFactory(classroom=classroom, teacher=teacher)
    grade = GradeFactory(classroom=classroom, subject=subject)
    refused = direction.delete(f"{URL}{subject.id}/")
    assert (refused.status_code, refused.json()["code"]) == (409, "subject_has_grades")
    grade.delete()
    assert direction.delete(f"{URL}{subject.id}/").status_code == 204


def test_archived_year_is_read_only(direction, school):
    year = AcademicYearFactory(school=school, is_archived=True)
    subject = SubjectFactory(classroom=make_classroom(school, year=year))
    args = (direction, subject.classroom, subject.teacher)
    responses = [
        create(*args),
        bulk(direction, subject.classroom, [item(subject.teacher)]),
        patch(direction, subject, coefficient=9),
        direction.delete(f"{URL}{subject.id}/"),
    ]
    assert [r.json()["code"] for r in responses] == ["year_archived"] * 4
    assert direction.get(f"{URL}{subject.id}/").status_code == 200


def test_SEC_01_other_school(direction, other_school):
    foreign = SubjectFactory(classroom=make_classroom(other_school))
    assert direction.get(URL).json()["count"] == 0
    assert direction.get(f"{URL}{foreign.id}/").status_code == 404
    assert patch(direction, foreign, coefficient=9).status_code == 404
    assert direction.delete(f"{URL}{foreign.id}/").status_code == 404
