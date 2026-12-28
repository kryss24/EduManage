"""API des élèves : droits, visibilité, isolation, création et modification."""

from datetime import date, timedelta

import pytest

from apps.academics.models import Enrollment, Guardian, MatriculeCounter, Student
from apps.core.models import AuditLog
from tests.factories import (
    AcademicYearFactory,
    ClassroomTeacherFactory,
    EnrollmentFactory,
    GuardianFactory,
    StudentFactory,
    StudentGuardianFactory,
    SuperAdminFactory,
    TeacherFactory,
    UserFactory,
)

from .student_helpers import BIRTH_DATE, URL, create, guardian, make_classroom, make_student, patch

pytestmark = pytest.mark.django_db


@pytest.fixture
def classroom(school):
    return make_classroom(school)


@pytest.fixture
def direction(auth_client, school):
    return auth_client(UserFactory(school=school))


@pytest.mark.parametrize(
    ("role", "read", "write"),
    [
        ("SCHOOL_ADMIN", 200, True),
        ("TEACHER", 200, False),
        ("PARENT", 200, False),
        ("CASHIER", 403, False),
    ],
)
def test_access_by_role(auth_client, school, classroom, role, read, write):
    student = make_student(classroom)
    link = student.student_guardians.get()
    client = auth_client(UserFactory(school=school, role=role))
    detail = f"{URL}{student.id}/"
    allowed = [201, 200, 201, 204, 204] if write else [403] * 5
    assert client.get(URL).status_code == read
    assert [
        create(client, classroom).status_code,
        patch(client, student, first_name="Zoé").status_code,
        client.post(f"{detail}guardians/", guardian(phone="699000000"), format="json").status_code,
        client.delete(f"{detail}guardians/{link.guardian_id}/").status_code,
        client.delete(detail).status_code,
    ] == allowed


def test_anonymous_is_rejected(api_client):
    assert api_client.get(URL).status_code == 401
    assert api_client.post(URL, {}).status_code == 401


def test_teacher_sees_only_students_of_assigned_classes(auth_client, school, classroom):
    mine = make_student(classroom)
    other = make_student(make_classroom(school, "CP2"))
    user = UserFactory(school=school, role="TEACHER")
    ClassroomTeacherFactory(classroom=classroom, teacher=TeacherFactory(school=school, user=user))
    client = auth_client(user)
    assert [s["id"] for s in client.get(URL).json()["results"]] == [str(mine.id)]
    assert client.get(f"{URL}{mine.id}/").status_code == 200
    assert client.get(f"{URL}{other.id}/").status_code == 404


def test_parent_sees_own_children_without_other_contacts(auth_client, school, classroom):
    child, other = make_student(classroom), make_student(classroom)
    user = UserFactory(school=school, role="PARENT")
    own = GuardianFactory(school=school, user=user)
    StudentGuardianFactory(student=child, guardian=own)
    teacher = TeacherFactory(school=school, phone="699112233", user=UserFactory(
        school=school, role="TEACHER"))  # fmt: skip
    ClassroomTeacherFactory(classroom=classroom, teacher=teacher)

    client = auth_client(user)
    assert [s["id"] for s in client.get(URL).json()["results"]] == [str(child.id)]
    assert client.get(f"{URL}{other.id}/").status_code == 404
    body = client.get(f"{URL}{child.id}/").json()
    assert [g["guardian_id"] for g in body["guardians"]] == [str(own.id)]
    assert set(body["classroom_teachers"]["fr_teacher"]) == {"id", "full_name"}


def test_SEC_01_other_school_is_invisible(direction, other_school, classroom):
    foreign_class = make_classroom(other_school)
    foreign = make_student(foreign_class)
    detail = f"{URL}{foreign.id}/"
    assert direction.get(URL).json()["count"] == 0
    assert direction.get(detail).status_code == 404
    assert patch(direction, foreign, first_name="X").status_code == 404
    assert direction.delete(detail).status_code == 404
    assert direction.get(f"{URL}?classroom={foreign_class.id}").json()["count"] == 0
    refused = create(direction, foreign_class)
    assert refused.status_code == 400
    assert list(refused.json()) == ["classroom"]


def test_super_admin_must_name_a_school(auth_client, school, classroom):
    make_student(classroom)
    client = auth_client(SuperAdminFactory())
    assert client.get(URL).status_code == 400
    assert client.get(URL, headers={"X-School-Id": str(school.id)}).json()["count"] == 1


def test_create_student_with_enrollment_and_guardian(direction, school, classroom):
    response = create(direction, classroom, matricule="PIRATE", school="x", id="x")
    assert response.status_code == 201, response.content
    body = response.json()
    assert set(body) == {
        "id", "school", "matricule", "first_name", "last_name", "birth_date", "gender",
        "is_active", "photo_url", "photo_refused", "current_enrollment", "guardians",
        "classroom_teachers", "created_at", "updated_at", "warnings",
    }  # fmt: skip
    assert body["matricule"] == "MAT-2026-00001"
    assert (body["school"], body["is_active"], body["photo_url"]) == (str(school.id), True, None)
    assert body["current_enrollment"]["classroom_name"] == "CP1"
    assert (
        body["guardians"][0].items()
        >= {
            "first_name": "Claire",
            "relationship": "MOTHER",
        }.items()
    )
    assert body["classroom_teachers"] == {"fr_teacher": None, "en_teacher": None}
    assert body["warnings"] == []
    entry = AuditLog.objects.get(action="create_student")
    assert "Ndongo" not in str(entry.metadata)


def test_creation_is_all_or_nothing_and_leaves_no_gap(direction, classroom, monkeypatch):
    def fail(*args, **kwargs):
        raise RuntimeError("panne")

    with monkeypatch.context() as patched:
        patched.setattr("apps.academics.api.services.students.set_guardians", fail)
        assert create(direction, classroom).status_code == 500
    assert not Student.objects.exists()
    assert not Enrollment.objects.exists()
    assert not MatriculeCounter.objects.exists()
    assert create(direction, classroom).json()["matricule"] == "MAT-2026-00001"


def test_matricule_skips_numbers_already_used(direction, school, other_school, classroom):
    StudentFactory(school=school, matricule="MAT-2026-00001")
    StudentFactory(school=other_school, matricule="MAT-2026-00002")
    assert create(direction, classroom).json()["matricule"] == "MAT-2026-00002"


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("first_name", " "),
        ("last_name", "x" * 151),
        ("gender", "X"),
        ("birth_date", "pas-une-date"),
        ("birth_date", (date.today() + timedelta(days=1)).isoformat()),
        ("birth_date", (date.today() - timedelta(days=365)).isoformat()),
        ("birth_date", "1980-01-01"),
        ("classroom", None),
        ("classroom", "pas-un-uuid"),
        ("guardians", []),
        ("guardians", None),
        ("guardians", "texte"),
        ("guardians", ["texte"]),
        ("guardians", [{"last_name": "Sans téléphone"}]),
        ("guardians", [guardian(phone="12")]),
        ("guardians", [guardian(email="pas-un-email")]),
        ("guardians", [guardian(relationship="COUSIN")]),
        ("guardians", [guardian(), guardian(last_name="Autre", phone="+237677889900")]),
    ],
)
def test_create_validation(direction, classroom, field, value):
    response = create(direction, classroom, **{field: value})
    assert response.status_code == 400
    assert list(response.json()) == [field]
    assert all(isinstance(message, str) for message in response.json()[field])
    assert not Student.objects.exists()


def test_guardian_errors_name_the_guardian(direction, classroom):
    guardians = [guardian(), guardian(phone="12")]
    message = create(direction, classroom, guardians=guardians).json()["guardians"][0]
    assert message.lower().startswith("tuteur 2 (téléphone) : ")


def test_list_filters_search_and_order(direction, school, classroom):
    anna = make_student(classroom, last_name="Abena", first_name="Anna", gender="F")
    zoe = make_student(make_classroom(school, "CP2"), last_name="Zang", is_active=False)
    phone = anna.student_guardians.get().guardian.phone.replace("+", "%2B")

    def ids(query):
        return [s["id"] for s in direction.get(f"{URL}?{query}").json()["results"]]

    assert ids("") == [str(anna.id), str(zoe.id)]
    assert ids("ordering=-last_name") == [str(zoe.id), str(anna.id)]
    assert ids(f"classroom={classroom.id}") == [str(anna.id)]
    assert ids("gender=F") == [str(anna.id)]
    assert ids("is_active=false") == [str(zoe.id)]
    assert ids("search=abena") == [str(anna.id)]
    assert ids(f"search={zoe.matricule}") == [str(zoe.id)]
    assert ids(f"search={phone}") == [str(anna.id)]
    assert ids("search=' OR 1=1 --") == []
    for query in ("ordering=school", "classroom=abc", "academic_year=abc", "gender=X"):
        assert direction.get(f"{URL}?{query}").status_code == 400


def test_current_enrollment_follows_the_year(direction, school, classroom):
    student = make_student(classroom)
    past = AcademicYearFactory(
        school=school, label="2000-2001", start_date="2000-09-01", end_date="2001-06-30"
    )
    old_class = make_classroom(school, "Ancienne", year=past)
    EnrollmentFactory(classroom=old_class, student=student)
    make_student(classroom)
    shown = direction.get(f"{URL}{student.id}/").json()["current_enrollment"]
    assert shown["classroom_name"] == "CP1"
    results = direction.get(f"{URL}?academic_year={past.id}").json()["results"]
    assert [s["current_enrollment"]["classroom_name"] for s in results] == ["Ancienne"]


def test_list_does_not_grow_queries(direction, classroom, django_assert_max_num_queries):
    for _ in range(12):
        make_student(classroom)
    with django_assert_max_num_queries(7):
        assert len(direction.get(URL).json()["results"]) == 12


def test_update_student_and_audit(direction, classroom):
    student = make_student(classroom)
    before = student.matricule
    body = patch(direction, student, first_name="Zoé", birth_date=BIRTH_DATE, matricule="X").json()
    assert (body["first_name"], body["matricule"]) == ("Zoé", before)
    entry = AuditLog.objects.get(action="update_student")
    assert entry.metadata == {"fields": ["birth_date", "first_name"]}
    patch(direction, student, first_name="Zoé")
    assert AuditLog.objects.filter(action="update_student").count() == 1


def test_put_is_refused(direction, classroom):
    student = make_student(classroom)
    assert direction.put(f"{URL}{student.id}/", {}, format="json").status_code == 405


def test_delete_student_keeps_guardian(direction, classroom):
    student = make_student(classroom)
    assert direction.delete(f"{URL}{student.id}/").status_code == 204
    assert not Student.objects.exists()
    assert Guardian.objects.count() == 1
    assert AuditLog.objects.get(action="delete_student").entity_id == str(student.id)
