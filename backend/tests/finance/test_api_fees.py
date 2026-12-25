"""API des pensions : droits, visibilité, règles et enregistrement."""

import pytest
from django.db import IntegrityError, transaction

from apps.core.models import AuditLog
from apps.finance import locks
from apps.finance.models import FeeConfig, FeeInstallment
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import (
    AcademicYearFactory,
    EnrollmentFactory,
    FeeConfigFactory,
    FeeInstallmentFactory,
    GuardianFactory,
    PaymentFactory,
    StudentGuardianFactory,
    SuperAdminFactory,
    UserFactory,
)

from .fee_helpers import OVERVIEW, SCHEDULE, URL, body, copy, put

pytestmark = pytest.mark.django_db


@pytest.fixture
def classroom(school):
    return make_classroom(school)


@pytest.fixture
def direction(auth_client, school):
    return auth_client(UserFactory(school=school))


def make_parent(student):
    user = UserFactory(school=student.school, role="PARENT")
    guardian = GuardianFactory(school=student.school, user=user)
    StudentGuardianFactory(student=student, guardian=guardian)
    return user


@pytest.mark.parametrize(
    ("role", "read", "detail", "write"),
    [
        ("SCHOOL_ADMIN", 200, 200, [200, 201, 200, 204]),
        ("CASHIER", 200, 200, [403] * 4),
        ("PARENT", 200, 404, [403] * 4),
        ("TEACHER", 403, 403, [403] * 4),
    ],
)
def test_access_by_role(auth_client, school, classroom, role, read, detail, write):
    config = FeeInstallmentFactory(
        fee_config__classroom=classroom, due_date="2026-09-20"
    ).fee_config
    second, third = make_classroom(school, "CP2"), make_classroom(school, "CP3")
    client = auth_client(UserFactory(school=school, role=role))
    assert client.get(URL).status_code == read
    assert client.get(OVERVIEW).status_code == read
    assert client.get(f"{URL}{config.id}/").status_code == detail
    assert [
        put(client, classroom).status_code,
        client.post(URL, {"classroom": str(second.id), **body()}, format="json").status_code,
        copy(client, classroom, [third]).status_code,
        client.delete(f"{URL}{config.id}/").status_code,
    ] == write


def test_anonymous_is_rejected(api_client):
    assert api_client.get(URL).status_code == 401
    assert api_client.get(OVERVIEW).status_code == 401


def test_super_admin_uses_the_school_header(auth_client, school, classroom):
    client = auth_client(SuperAdminFactory())
    assert client.get(URL).status_code == 400
    response = client.put(
        f"/api/fees/classrooms/{classroom.id}/config/",
        body(),
        format="json",
        headers={"X-School-Id": str(school.id)},
    )
    assert response.status_code == 200


def test_expected_total_counts_active_students(direction, classroom):
    make_student(classroom)
    make_student(classroom)
    make_student(classroom, is_active=False)
    created = put(direction, classroom).json()
    assert (created["students_count"], created["expected_total"]) == (2, 300_000)
    assert [i["order"] for i in created["installments"]] == [1, 2, 3]
    assert (created["classroom_name"], created["is_year_archived"]) == ("CP1", False)
    row = direction.get(OVERVIEW).json()["classrooms"][0]
    assert row["students_count"] == 2
    assert row["config"] == created


def test_parent_reads_only_the_classes_of_their_children(auth_client, school, classroom):
    other = make_classroom(school, "CP2")
    for item in (classroom, other):
        FeeInstallmentFactory(fee_config__classroom=item)
    client = auth_client(make_parent(make_student(classroom)))
    results = client.get(URL).json()["results"]
    assert [c["classroom_name"] for c in results] == ["CP1"]
    assert client.get(f"{URL}{other.fee_config.id}/").status_code == 404
    overview = client.get(OVERVIEW).json()
    assert [row["classroom_name"] for row in overview["classrooms"]] == ["CP1"]
    # L'effectif et la recette attendue ne regardent pas les familles.
    for shown in (results[0], overview["classrooms"][0], overview["classrooms"][0]["config"]):
        assert not {"students_count", "expected_total"} & set(shown)


def test_overview_selects_a_year(auth_client, direction, school, classroom):
    old = AcademicYearFactory(
        school=school, label="2024-2025", start_date="2024-09-01", end_date="2025-06-30"
    )
    past = make_classroom(school, "Ancienne", year=old)
    body_ = direction.get(OVERVIEW).json()
    assert [y["label"] for y in body_["available_years"]][-1] == "2024-2025"
    assert body_["academic_year"] == str(classroom.academic_year_id)
    row = body_["classrooms"][0]
    assert (row["classroom_name"], row["is_configured"], row["config"]) == ("CP1", False, None)
    shown = direction.get(f"{OVERVIEW}?academic_year={old.id}").json()
    assert [row["classroom_name"] for row in shown["classrooms"]] == ["Ancienne"]
    assert direction.get(f"{OVERVIEW}?academic_year=x").status_code == 400
    foreign = AcademicYearFactory()
    assert direction.get(f"{OVERVIEW}?academic_year={foreign.id}").status_code == 404

    student = make_student(classroom)
    client = auth_client(make_parent(student))
    assert client.get(f"{OVERVIEW}?academic_year={old.id}").status_code == 404
    EnrollmentFactory(student=student, classroom=past)
    assert client.get(f"{OVERVIEW}?academic_year={old.id}").status_code == 200


def test_overview_of_a_school_without_year(direction):
    assert direction.get(OVERVIEW).json() == {
        "academic_year": None,
        "available_years": [],
        "classrooms": [],
    }


def test_SEC_01_other_school(direction, other_school):
    foreign = make_classroom(other_school)
    config = FeeInstallmentFactory(fee_config__classroom=foreign).fee_config
    assert direction.get(URL).json()["count"] == 0
    assert direction.get(f"{URL}{config.id}/").status_code == 404
    assert put(direction, foreign).status_code == 404
    assert direction.delete(f"{URL}{config.id}/").status_code == 404
    created = direction.post(URL, {"classroom": str(foreign.id), **body()}, format="json")
    assert (created.status_code, list(created.json())) == (400, ["classroom"])


def test_filters_search_and_ordering(direction, school, classroom):
    FeeConfigFactory(classroom=classroom, total_amount=200)
    FeeConfigFactory(classroom=make_classroom(school, "SIL"), total_amount=100)

    def names(query):
        return [c["classroom_name"] for c in direction.get(f"{URL}?{query}").json()["results"]]

    assert names("") == ["CP1", "SIL"]
    assert names("ordering=total_amount") == ["SIL", "CP1"]
    assert names(f"classroom={classroom.id}") == ["CP1"]
    assert names(f"academic_year={classroom.academic_year_id}") == ["CP1", "SIL"]
    assert names("search=sil") == ["SIL"]
    assert names("search=' OR 1=1 --") == []
    assert direction.get(f"{URL}?ordering=school").status_code == 400


def test_reads_do_not_grow_queries(direction, school, django_assert_max_num_queries):
    for number in range(12):
        FeeInstallmentFactory(fee_config__classroom=make_classroom(school, f"C{number:02}"))
    with django_assert_max_num_queries(6):
        assert direction.get(URL).json()["count"] == 12
    with django_assert_max_num_queries(6):
        assert len(direction.get(OVERVIEW).json()["classrooms"]) == 12


def refused(client, classroom, **kwargs):
    response = put(client, classroom, **kwargs)
    assert response.status_code == 400, response.content
    assert not FeeConfig.objects.exists()
    return response.json()


@pytest.mark.parametrize("total", [149_999, 150_001])
def test_installments_must_add_up(direction, classroom, total):
    assert "somme des tranches" in refused(direction, classroom, total=total)["installments"][0]


@pytest.mark.parametrize("total", [0, -5, 150_000.0, 1500.5, "150000", True, None, 3 * 10**9])
def test_total_must_be_a_positive_integer(direction, classroom, total):
    assert list(refused(direction, classroom, total=total)) == ["total_amount"]


@pytest.mark.parametrize(
    ("change", "message"),
    [
        ({"amount": 0}, "Tranche 2 (Montant)"),
        ({"amount": 60_000.5}, "Tranche 2 (Montant)"),
        ({"label": " "}, "Tranche 2 (Libellé)"),
        ({"due_date": "15/11/2026"}, "Tranche 2 (Échéance)"),
        ({"due_date": "2027-07-01"}, "Tranche 2 : l'échéance doit être comprise"),
        ({"due_date": "2026-09-15"}, "Tranche 2 : l'échéance doit suivre"),
        ({"due_date": "2026-09-10"}, "Tranche 2 : l'échéance doit suivre"),
    ],
)
def test_invalid_installment(direction, classroom, change, message):
    items = [SCHEDULE[0], {**SCHEDULE[1], **change}, SCHEDULE[2]]
    errors = refused(direction, classroom, items=items)["installments"]
    assert errors[0].startswith(message)


def test_number_of_installments_is_limited(direction, classroom):
    assert "installments" in refused(direction, classroom, items=[])
    assert "installments" in refused(direction, classroom, items=SCHEDULE * 5)


def test_create_refuses_an_existing_config(direction, classroom, other_school):
    data = {"classroom": str(classroom.id), "school": str(other_school.id), **body()}
    created = direction.post(URL, data, format="json")
    assert created.status_code == 201
    assert created.json()["school"] == str(classroom.school_id)
    again = direction.post(URL, data, format="json")
    assert (again.status_code, again.json()["code"]) == (409, "fee_config_already_exists")


def test_replacement_is_atomic_and_audited(direction, classroom):
    first = put(direction, classroom).json()
    assert put(direction, classroom, total=1).status_code == 400
    assert direction.get(f"{URL}{first['id']}/").json() == first

    put(direction, classroom)  # identique : aucune trace de modification
    assert not AuditLog.objects.filter(action="update_fee_config").exists()
    items = [{**SCHEDULE[0], "amount": 90_000}, SCHEDULE[1]]
    second = put(direction, classroom, items=items).json()
    assert second["id"] == first["id"]
    # Les tranches gardent leur identifiant : les paiements y seront rattachés.
    kept = [item["id"] for item in first["installments"][:2]]
    assert [item["id"] for item in second["installments"]] == kept
    log = AuditLog.objects.get(action="update_fee_config").metadata
    assert (len(log["old"]["installments"]), len(log["new"]["installments"])) == (3, 2)


def test_delete_and_audit(direction, classroom):
    config = put(direction, classroom).json()
    assert direction.delete(f"/api/academics/classrooms/{classroom.id}/").status_code == 409
    assert direction.delete(f"{URL}{config['id']}/").status_code == 204
    assert not FeeInstallment.objects.exists()
    log = AuditLog.objects.get(action="delete_fee_config")
    assert (log.entity_id, log.metadata["total_amount"]) == (config["id"], 150_000)


def test_archived_year_is_read_only(direction, school):
    year = AcademicYearFactory(school=school, is_archived=True)
    classroom = make_classroom(school, year=year)
    config = FeeInstallmentFactory(fee_config__classroom=classroom).fee_config
    fresh = make_classroom(school, "CP2", year=year)
    responses = [
        put(direction, classroom),
        direction.post(URL, {"classroom": str(fresh.id), **body()}, format="json"),
        direction.delete(f"{URL}{config.id}/"),
        copy(direction, classroom, [fresh]),
    ]
    assert [r.json().get("code") for r in responses] == ["year_archived"] * 4
    assert direction.get(f"{URL}{config.id}/").json()["is_year_archived"] is True


def test_nothing_is_locked_before_payments_exist(classroom):
    installment = FeeInstallmentFactory(fee_config__classroom=classroom)
    assert locks.is_installment_locked(installment) is False
    assert locks.is_config_locked(installment.fee_config) is False


def test_paid_installments_are_protected(direction, school, classroom):
    config = put(direction, classroom).json()
    # 30 000 F payés par un élève sur la troisième tranche, 10 000 F par un autre.
    third = FeeInstallment.objects.get(order=3)
    for amount in (30_000, 10_000):
        PaymentFactory(installment=third, student=make_student(classroom), amount=amount)
    assert locks.paid_amount(third) == 30_000
    config = direction.get(f"{URL}{config['id']}/").json()

    removed = put(direction, classroom, total=110_000, items=SCHEDULE[:2])
    lowered = [*SCHEDULE[:2], {**SCHEDULE[2], "amount": 29_999}]
    too_low = put(direction, classroom, total=139_999, items=lowered)
    source = make_classroom(school, "CP2")
    put(direction, source)
    overwritten = copy(direction, source, [classroom], overwrite=True)
    deleted = direction.delete(f"{URL}{config['id']}/")
    for response in (removed, too_low, overwritten, deleted):
        assert response.status_code == 409
        assert response.json()["code"] == "fee_config_has_payments"
    assert direction.get(f"{URL}{config['id']}/").json() == config

    allowed = [*SCHEDULE[:2], {**SCHEDULE[2], "amount": 30_000}]
    assert put(direction, classroom, total=140_000, items=allowed).status_code == 200


def test_a_cancelled_payment_still_protects_its_installment(direction, classroom):
    put(direction, classroom)
    third = FeeInstallment.objects.get(order=3)
    PaymentFactory(installment=third, student=make_student(classroom), cancelled=True)
    assert put(direction, classroom, total=110_000, items=SCHEDULE[:2]).status_code == 409
    lowered = [*SCHEDULE[:2], {**SCHEDULE[2], "amount": 1}]
    assert put(direction, classroom, total=110_001, items=lowered).status_code == 200


def test_database_refuses_invalid_rows(classroom):
    config = FeeInstallmentFactory(fee_config__classroom=classroom).fee_config
    common = {"school": config.school, "fee_config": config, "label": "X", "due_date": "2026-10-01"}
    for wrong in ({"order": 1, "amount": 5}, {"order": 2, "amount": 0}, {"order": 0, "amount": 5}):
        with pytest.raises(IntegrityError), transaction.atomic():
            FeeInstallment.objects.bulk_create([FeeInstallment(**common, **wrong)])
