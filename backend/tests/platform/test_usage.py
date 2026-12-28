"""Mesure d'usage et vue globale."""

import datetime

import pytest
from django.core.management import call_command
from django.utils import timezone

from apps.accounts.models import User
from apps.platform.dashboard import percentile_95
from apps.platform.models import ActiveDay, UsageCounter
from apps.platform.modules import MEASURED_MODULES, Module
from apps.platform.usage import RESPONSE_BOUNDS_MS, module_of, record_usage
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import SuperAdminFactory, UserFactory

pytestmark = pytest.mark.django_db
URL = "/api/dashboards/platform/"


@pytest.fixture
def tracking(settings):
    settings.USAGE_TRACKING = True


@pytest.mark.parametrize(
    ("route", "module"),
    [
        ("api/students/(?P<pk>[^/.]+)/$", Module.STUDENTS),
        ("api/students/(?P<pk>[^/.]+)/photo/$", None),
        ("api/students/<uuid:student_id>/report-card.pdf", Module.REPORT_CARDS),
        ("api/students/<uuid:student_id>/grades/", Module.GRADES),
        ("api/classrooms/<uuid:classroom_id>/teachers/", Module.TEACHERS),
        ("api/teachers/me/salaries/", Module.SALARIES),
        ("api/parent/support-requests/", Module.SUPPORT_REQUESTS),
        ("api/parent/children/", Module.PARENT_SPACE),
        ("api/parent/notifications/unread-count/", None),
        ("api/school-settings/images/<str:kind>/", Module.SCHOOL_LOGO),
        ("api/auth/me/", None),
    ],
)
def test_module_of_a_route(route, module):
    assert module_of(route) == module


def test_a_request_counts_once_without_what_was_done(auth_client, tracking, school):
    client = auth_client(UserFactory(school=school))
    client.get("/api/students/")
    client.get("/api/students/")
    counter = UsageCounter.objects.get()
    assert (counter.school, counter.module, counter.actions) == (school, "students", 2)
    assert counter.errors == 0 and sum(counter.responses) == 2
    assert ActiveDay.objects.values_list("role", flat=True).get() == "SCHOOL_ADMIN"


def test_edumanage_and_strangers_are_not_counted(auth_client, api_client, tracking, school):
    api_client.get("/api/students/")
    client = auth_client(SuperAdminFactory())
    assert client.get("/api/students/", headers={"X-School-Id": str(school.pk)}).status_code == 200
    assert not UsageCounter.objects.exists() and not ActiveDay.objects.exists()


def test_a_failed_measure_never_breaks_the_answer(auth_client, tracking, school, monkeypatch):
    monkeypatch.setattr("apps.platform.usage._ACTIVE", "SELECT %s, %s, %s FROM absente")
    response = auth_client(UserFactory(school=school)).get("/api/students/")
    assert response.status_code == 200 and not UsageCounter.objects.exists()


def test_old_usage_is_deleted(school):
    user = UserFactory(school=school)
    today = timezone.localdate()
    for age in (5, 101):
        day = today - datetime.timedelta(days=age)
        ActiveDay.objects.create(school=school, user=user, role=user.role, day=day)
    call_command("delete_old_usage")
    assert ActiveDay.objects.count() == 1


def test_percentile():
    empty = [0] * (len(RESPONSE_BOUNDS_MS) + 1)
    assert percentile_95(empty) is None
    assert percentile_95([95, 5, *empty[2:]]) == RESPONSE_BOUNDS_MS[0]
    assert percentile_95([94, 6, *empty[2:]]) == RESPONSE_BOUNDS_MS[1]
    assert percentile_95([*empty[:-1], 1]) == RESPONSE_BOUNDS_MS[-1]


def test_dashboard(auth_client, school, other_school):
    make_student(make_classroom(school, "CP1"))
    teacher = UserFactory(school=school, role=User.Role.TEACHER)
    teacher.role = User.Role.TEACHER
    for module, is_error in ((Module.GRADES, False), (Module.GRADES, True), (None, False)):
        record_usage(
            school_id=school.pk, user=teacher, module=module, is_error=is_error, duration_ms=350
        )
    other_school.is_active = False
    other_school.save()

    response = auth_client(SuperAdminFactory()).get(URL)
    assert response.status_code == 200, response.content
    body = response.json()
    assert (body["active_schools_count"], body["inactive_schools_count"]) == (1, 1)
    assert body["students_count"] == 1
    row = next(row for row in body["schools"] if row["id"] == str(school.pk))
    assert (row["students_count"], row["students_limit"], row["active_users_count"]) == (1, 200, 1)
    assert row["last_activity_at"] and row["steps"]["students"] and row["steps"]["results"] is None
    closed = next(row for row in body["schools"] if row["id"] == str(other_school.pk))
    assert closed["last_activity_at"] is None and not any(closed["steps"].values())

    assert len(body["weeks"]) == 12
    assert datetime.date.fromisoformat(body["weeks"][-1]).weekday() == 0
    roles = {row["role"]: row for row in body["roles"]}
    assert roles["TEACHER"]["accounts_count"] == 1
    assert roles["TEACHER"]["weekly_active"][-1] == 1
    modules = {row["module"]: row for row in body["modules"]}
    assert list(modules) == [str(module) for module in MEASURED_MODULES]
    assert modules["grades"] == {
        "module": "grades",
        "schools_count": 1,
        "actions_count": 2,
        "errors_count": 1,
        "response_ms": 400,
    }
    assert modules["salaries"]["response_ms"] is None
    assert [len(row) for row in body["busy_hours"]] == [6] * 7
    assert sum(map(sum, body["busy_hours"])) == 2


def test_dashboard_never_names_a_person(auth_client, school):
    student = make_student(make_classroom(school, "CP1"), last_name="Introuvable")
    content = auth_client(SuperAdminFactory()).get(URL).content.decode()
    assert school.name in content and student.last_name not in content


@pytest.mark.parametrize("role", ["SCHOOL_ADMIN", "TEACHER", "CASHIER"])
def test_dashboard_is_closed_to_schools(auth_client, school, role):
    assert auth_client(UserFactory(school=school, role=role)).get(URL).status_code == 403


def test_dashboard_reads_a_fixed_number_of_queries(
    auth_client, school, other_school, django_assert_max_num_queries
):
    client = auth_client(SuperAdminFactory())
    with django_assert_max_num_queries(35):
        client.get(URL)
