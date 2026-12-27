"""API des enseignants : droits, salaire, compte, classes et suppression."""

import pytest

from apps.academics.models import Teacher
from apps.accounts.models import User
from apps.core.models import AuditLog
from apps.grades.models import Grade
from tests.factories import (
    AcademicYearFactory,
    ClassroomTeacherFactory,
    GradeFactory,
    SubjectFactory,
    SuperAdminFactory,
    TeacherFactory,
    UserFactory,
)

from .student_helpers import make_classroom

pytestmark = pytest.mark.django_db
URL = "/api/teachers/"
PUBLIC_KEYS = {
    "id", "school", "user", "account_is_active", "first_name", "last_name", "email", "phone",
    "language_section", "is_active", "assignments", "subjects_count", "created_at", "updated_at",
}  # fmt: skip


@pytest.fixture
def classroom(school):
    return make_classroom(school)


@pytest.fixture
def direction(auth_client, school):
    return auth_client(UserFactory(school=school))


def payload(**fields):
    base = {
        "first_name": "Luc",
        "last_name": "Ewane",
        "email": "luc@ecole.test",
        "language_section": "EN",
    }
    return {**base, **fields}


def create(client, **fields):
    return client.post(URL, payload(**fields), format="json")


def patch(client, teacher, **fields):
    return client.patch(f"{URL}{teacher.id}/", fields, format="json")


@pytest.mark.parametrize(
    ("role", "read", "write"),
    [
        ("SCHOOL_ADMIN", 200, [201, 200, 204]),
        ("TEACHER", 200, [403] * 3),
        ("PARENT", 403, [403] * 3),
        ("CASHIER", 403, [403] * 3),
    ],
)
def test_access_by_role(auth_client, school, role, read, write):
    teacher = TeacherFactory(school=school)
    client = auth_client(UserFactory(school=school, role=role))
    assert client.get(URL).status_code == read
    assert [
        create(client).status_code,
        patch(client, teacher, first_name="Zoé").status_code,
        client.delete(f"{URL}{teacher.id}/").status_code,
    ] == write


def test_anonymous_is_rejected(api_client):
    assert api_client.get(URL).status_code == 401


def test_salary_key_exists_only_for_authorised_roles(auth_client, school):
    user = UserFactory(school=school, role="TEACHER")
    teacher = TeacherFactory(school=school, user=user, monthly_salary=150_000)
    detail = f"{URL}{teacher.id}/"

    client = auth_client(user)
    assert set(client.get(URL).json()["results"][0]) == PUBLIC_KEYS
    assert set(client.get(detail).json()) == PUBLIC_KEYS | {"subjects"}

    client = auth_client(UserFactory(school=school))
    assert client.get(URL).json()["results"][0]["monthly_salary"] == 150_000
    assert set(client.get(detail).json()) == PUBLIC_KEYS | {"subjects", "monthly_salary"}


def test_super_admin_uses_the_school_header(auth_client, school):
    TeacherFactory(school=school, monthly_salary=1)
    client = auth_client(SuperAdminFactory())
    assert client.get(URL).status_code == 400
    body = client.get(URL, headers={"X-School-Id": str(school.id)}).json()
    assert body["results"][0]["monthly_salary"] == 1


def test_teacher_sees_only_colleagues_and_shared_classes(auth_client, school, classroom):
    user = UserFactory(school=school, role="TEACHER")
    me = TeacherFactory(school=school, user=user, last_name="A")
    ClassroomTeacherFactory(classroom=classroom, teacher=me)
    colleague = ClassroomTeacherFactory(classroom=classroom, section="EN").teacher
    elsewhere = make_classroom(school, "CP2")
    ClassroomTeacherFactory(classroom=elsewhere, section="EN", teacher=colleague)
    SubjectFactory(classroom=elsewhere, teacher=colleague)
    SubjectFactory(classroom=classroom, teacher=colleague, name="Reading")
    stranger = TeacherFactory(school=school)

    client = auth_client(user)
    assert {t["id"] for t in client.get(URL).json()["results"]} == {str(me.id), str(colleague.id)}
    assert client.get(f"{URL}{stranger.id}/").status_code == 404
    body = client.get(f"{URL}{colleague.id}/").json()
    assert [a["classroom_name"] for a in body["assignments"]] == ["CP1"]
    assert [s["name"] for s in body["subjects"]] == ["Reading"]
    assert body["subjects_count"] == 1


def test_SEC_01_other_school(direction, other_school):
    stranger = TeacherFactory(school=other_school)
    assert direction.get(URL).json()["count"] == 0
    assert direction.get(f"{URL}{stranger.id}/").status_code == 404
    assert patch(direction, stranger, first_name="X").status_code == 404
    assert direction.delete(f"{URL}{stranger.id}/").status_code == 404
    foreign = str(make_classroom(other_school).id)
    response = create(direction, classroom_ids=[foreign])
    assert response.status_code == 400 and "classroom_ids" in response.json()
    assert not Teacher.objects.filter(email="luc@ecole.test").exists()


def test_filters_search_and_ordering(direction, school, classroom):
    ClassroomTeacherFactory(
        classroom=classroom, teacher=TeacherFactory(school=school, last_name="Abena")
    )
    TeacherFactory(school=school, last_name="Zang", language_section="EN", is_active=False)

    def names(query):
        return [t["last_name"] for t in direction.get(f"{URL}?{query}").json()["results"]]

    assert names("") == ["Abena", "Zang"]
    assert names(f"classroom={classroom.id}") == ["Abena"]
    assert names("language_section=EN") == ["Zang"]
    assert names("is_active=true") == ["Abena"]
    assert names("search=zan") == ["Zang"]
    assert names("search=' OR 1=1 --") == []
    assert names("ordering=-last_name") == ["Zang", "Abena"]
    assert direction.get(f"{URL}?ordering=monthly_salary").status_code == 400
    assert direction.get(f"{URL}?language_section=DE").status_code == 400


def test_list_does_not_grow_queries(direction, school, classroom, django_assert_max_num_queries):
    for number in range(12):
        SubjectFactory(classroom=make_classroom(school, f"C{number}"))
    with django_assert_max_num_queries(8):
        assert direction.get(URL).json()["count"] == 12


def test_create_with_classes_ignores_forbidden_fields(direction, school, other_school, classroom):
    stranger = UserFactory(school=school, role="TEACHER")
    response = create(
        direction,
        email="Luc@Ecole.test",
        monthly_salary=145_000,
        classroom_ids=[str(classroom.id)],
        school=str(other_school.id),
        user=str(stranger.id),
    )
    assert response.status_code == 201
    body = response.json()
    assert (body["email"], body["monthly_salary"]) == ("luc@ecole.test", 145_000)
    assert (body["school"], body["user"]) == (str(school.id), None)
    assert body["account_is_active"] is None
    assert [(a["classroom_name"], a["section"]) for a in body["assignments"]] == [("CP1", "EN")]


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("email", ""),
        ("email", "pas-une-adresse"),
        ("phone", "abc"),
        ("language_section", "DE"),
        ("monthly_salary", -1),
        ("monthly_salary", 1.5),
        ("last_name", " "),
    ],
)
def test_invalid_fields(direction, field, value):
    response = create(direction, **{field: value})
    assert response.status_code == 400
    assert list(response.json()) == [field]


def test_email_is_unique_per_school(direction, school, other_school):
    TeacherFactory(school=other_school, email="luc@ecole.test")
    assert create(direction).status_code == 201
    assert "email" in create(direction, email="LUC@ecole.test").json()
    second = TeacherFactory(school=school, email="b@ecole.test")
    assert patch(direction, second, email="luc@ecole.test").status_code == 400


def test_occupied_section_cancels_the_whole_creation(direction, school, classroom):
    free = make_classroom(school, "CP2")
    ClassroomTeacherFactory(classroom=classroom, section="EN")
    response = create(direction, classroom_ids=[str(free.id), str(classroom.id)])
    assert response.status_code == 409
    assert response.json()["code"] == "section_already_assigned"
    assert not Teacher.objects.filter(email="luc@ecole.test").exists()
    assert not free.classroom_teachers.exists()


def test_classroom_ids_only_touch_the_active_year(direction, school, classroom):
    teacher = ClassroomTeacherFactory(classroom=classroom).teacher
    archived = AcademicYearFactory(
        school=school, label="2024-2025", start_date="2024-09-01", end_date="2025-06-30"
    )
    old = make_classroom(school, "Ancienne", year=archived)
    ClassroomTeacherFactory(classroom=old, teacher=teacher)
    other_old = make_classroom(school, "Autre ancienne", year=archived)
    refused = patch(direction, teacher, classroom_ids=[str(other_old.id)])
    assert refused.status_code == 400 and "classroom_ids" in refused.json()
    archived.is_archived = True
    archived.save()

    new = make_classroom(school, "CP2")
    body = patch(direction, teacher, classroom_ids=[str(new.id)]).json()
    assert [a["classroom_name"] for a in body["assignments"]] == ["CP2", "Ancienne"]
    refused = patch(direction, teacher, classroom_ids=[str(other_old.id)])
    assert refused.json()["code"] == "year_archived"


def test_class_with_subjects_cannot_be_removed(direction, classroom):
    teacher = SubjectFactory(classroom=classroom).teacher
    response = patch(direction, teacher, first_name="Changé", classroom_ids=[])
    assert response.json()["code"] == "teacher_has_subjects_in_classroom"
    teacher.refresh_from_db()
    assert teacher.first_name != "Changé"


def test_section_is_fixed_once_assigned(direction, school, classroom):
    assigned = ClassroomTeacherFactory(classroom=classroom).teacher
    response = patch(direction, assigned, language_section="EN")
    assert (response.status_code, response.json()["code"]) == (409, "teacher_has_assignments")
    free = TeacherFactory(school=school)
    assert patch(direction, free, language_section="EN").json()["language_section"] == "EN"


def test_create_account_sends_an_invitation(
    direction, school, mailoutbox, django_capture_on_commit_callbacks
):
    with django_capture_on_commit_callbacks(execute=True):
        body = create(direction, create_account=True).json()
    user = User.objects.get(pk=body["user"])
    assert (user.role, user.school, user.email) == ("TEACHER", school, "luc@ecole.test")
    assert body["account_is_active"] is True
    assert len(mailoutbox) == 1


def test_create_account_reuses_only_a_free_teacher_account(direction, school):
    free = UserFactory(school=school, role="TEACHER", email="luc@ecole.test")
    assert create(direction, create_account=True).json()["user"] == str(free.id)
    UserFactory(school=school, role="CASHIER", email="caisse@ecole.test")
    refused = create(direction, email="caisse@ecole.test", create_account=True)
    assert refused.status_code == 400 and "email" in refused.json()
    # Celui d'une autre école se relie, sous réserve de son accord (test_teacher_requests).
    parent = UserFactory(role="PARENT")
    assert create(direction, email=parent.email, create_account=True).status_code == 400
    assert Teacher.objects.for_school(school).count() == 1


def test_create_account_needs_an_active_teacher_with_an_email(direction, school):
    without_email = TeacherFactory(school=school)
    assert "email" in patch(direction, without_email, create_account=True).json()
    inactive = TeacherFactory(school=school, email="x@ecole.test", is_active=False)
    assert "create_account" in patch(direction, inactive, create_account=True).json()


def test_deactivation_keeps_everything_and_the_account_on_request(direction, school, classroom):
    user = UserFactory(school=school, role="TEACHER")
    teacher = TeacherFactory(school=school, user=user)
    SubjectFactory(
        classroom=classroom,
        teacher=ClassroomTeacherFactory(classroom=classroom, teacher=teacher).teacher,
    )
    assert "deactivate_account" in patch(direction, teacher, deactivate_account=True).json()
    body = patch(direction, teacher, is_active=False).json()
    assert (body["is_active"], body["account_is_active"]) == (False, True)
    assert (len(body["assignments"]), body["subjects_count"]) == (1, 1)
    assert patch(direction, teacher, deactivate_account=True).json()["account_is_active"] is False
    user.refresh_from_db()
    assert user.is_active is False
    other = str(make_classroom(school, "CP2").id)
    refused = patch(direction, teacher, classroom_ids=[str(classroom.id), other])
    assert refused.status_code == 400 and "classroom_ids" in refused.json()


def test_delete_is_protected(direction, school, classroom):
    assigned = ClassroomTeacherFactory(classroom=classroom).teacher
    grade = GradeFactory(classroom=make_classroom(school, "CP2"))
    grader = TeacherFactory(school=school, user=grade.entered_by)
    for teacher in (assigned, grader):
        response = direction.delete(f"{URL}{teacher.id}/")
        assert (response.status_code, response.json()["code"]) == (409, "teacher_has_dependencies")
    assert Grade.objects.count() == 1
    free = TeacherFactory(school=school)
    assert direction.delete(f"{URL}{free.id}/").status_code == 204
    assert AuditLog.objects.get(action="delete_teacher").entity_id == str(free.id)


def test_audit_has_no_personal_value(direction, school):
    teacher = TeacherFactory(school=school, monthly_salary=100_000)
    patch(direction, teacher, monthly_salary=987_654, phone="+237 699112233", is_active=False)
    log = AuditLog.objects.get(action="update_teacher")
    assert log.metadata == {
        "fields": ["is_active", "monthly_salary", "phone"],
        "is_active": {"old": True, "new": False},
    }
