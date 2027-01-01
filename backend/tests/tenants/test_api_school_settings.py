"""API des réglages d'une école : droits, isolation, validation et audit."""

import pytest

from apps.core.models import AuditLog
from apps.tenants.models import SchoolSettings
from apps.tenants.school_settings import get_school_settings
from tests.factories import SuperAdminFactory, UserFactory

pytestmark = pytest.mark.django_db
URL = "/api/school-settings/"
METHODS = ["CASH", "MOBILE_MONEY", "BANK_TRANSFER", "CHECK"]
DEFAULTS = {
    "address": "",
    "phone": "",
    "email": "",
    "head_name": "",
    "head_title": "Directeur",
    "default_class_capacity": None,
    "pass_threshold": 10,
    "grade_step": 0.25,
    "appreciation_bands": [
        {"min": 16, "label": "Excellent"},
        {"min": 14, "label": "Très bien"},
        {"min": 12, "label": "Bien"},
        {"min": 10, "label": "Assez bien"},
        {"min": 8, "label": "Passable"},
        {"min": 0, "label": "Insuffisant"},
    ],
    "accepted_payment_methods": METHODS,
    "overdue_grace_days": 0,
    "receipt_footer": "",
    "parents_see_rank": True,
    "parents_see_class_average": True,
    "parents_can_write": True,
    "roll_call_mode": "HALF_DAY",
    "afternoon_starts_at": "12:00",
    "late_after_minutes": 10,
    "check_in_enabled": False,
    "check_in_mode": "HALF_DAY",
    "check_in_opens_before": 10,
    "check_in_late_after": 15,
    "absence_alerts": True,
    "check_missing_check_in": True,
    "check_missing_roll_call": True,
    "check_wrong_room": True,
    "check_left_during_day": True,
    "check_phone_clock": True,
    "check_repeated_absences": True,
    "repeated_absence_hours": 10,
    "uncounted_after_minutes": 60,
    "suggest_deductions": False,
}


@pytest.fixture
def direction(auth_client, school):
    return auth_client(UserFactory(school=school, role="SCHOOL_ADMIN"))


def patch(client, **data):
    return client.patch(URL, data, format="json")


@pytest.mark.parametrize(
    ("role", "read", "write"),
    [
        ("SCHOOL_ADMIN", 200, 200),
        ("TEACHER", 200, 403),
        ("PARENT", 200, 403),
        ("CASHIER", 200, 403),
    ],
)
def test_access_by_role(auth_client, school, role, read, write):
    client = auth_client(UserFactory(school=school, role=role))
    assert client.get(URL).status_code == read
    assert patch(client, head_name="Awa Ndi").status_code == write
    assert SchoolSettings.objects.exists() is (write == 200)


def test_anonymous_is_rejected(api_client):
    assert api_client.get(URL).status_code == 401
    assert patch(api_client, head_name="X").status_code == 401


def test_super_admin_must_name_a_school(auth_client, school, other_school):
    client = auth_client(SuperAdminFactory())
    headers = {"X-School-Id": str(school.id)}
    assert client.get(URL).status_code == 400
    assert patch(client, head_name="X").status_code == 400
    assert client.get(URL, headers=headers).json()["name"] == school.name
    response = client.patch(URL, {"head_name": "Awa"}, format="json", headers=headers)
    assert response.status_code == 200
    assert get_school_settings(school).head_name == "Awa"
    assert get_school_settings(other_school).head_name == ""


def test_inactive_school_is_cut_off(direction, school):
    school.is_active = False
    school.save()
    assert direction.get(URL).status_code == 403


def test_other_methods_are_refused(direction):
    assert direction.post(URL, {}, format="json").status_code == 405
    assert direction.put(URL, {}, format="json").status_code == 405
    assert direction.delete(URL).status_code == 405


def test_defaults_without_a_row(direction, school):
    body = direction.get(URL).json()
    platform = {"name": school.name, "city": "Douala", "currency": "XAF"}
    platform["parent_accounts_allowed"] = True
    updated_at = body.pop("updated_at")
    assert body == {**DEFAULTS, **platform, "timezone": "Africa/Douala"}
    assert updated_at is not None
    assert not SchoolSettings.objects.exists()  # lire n'écrit jamais


def test_numbers_are_json_numbers(direction):
    body = direction.get(URL).json()
    assert not isinstance(body["pass_threshold"], str)
    assert not isinstance(body["grade_step"], str)


def test_partial_update_returns_everything_and_keeps_the_rest(direction, school):
    assert patch(direction, address="Rue 12", overdue_grace_days=7).status_code == 200
    body = patch(direction, grade_step=0.5).json()
    assert body.items() >= {
        **DEFAULTS, "address": "Rue 12", "overdue_grace_days": 7, "grade_step": 0.5,
    }.items()  # fmt: skip
    assert SchoolSettings.objects.count() == 1


def test_SEC_01_each_school_has_its_own_settings(direction, school, other_school):
    SchoolSettings.objects.create(school=other_school, address="Ailleurs")
    response = direction.patch(
        URL,
        {"address": "Ici", "school": str(other_school.id), "school_id": str(other_school.id)},
        format="json",
    )
    assert response.json()["address"] == "Ici"
    assert get_school_settings(school).address == "Ici"
    assert get_school_settings(other_school).address == "Ailleurs"


def test_read_only_and_unknown_fields_are_ignored(direction, school):
    before = direction.get(URL).json()
    response = patch(
        direction, name="Piratée", city="X", currency="EUR", timezone="UTC",
        updated_at="2001-01-01T00:00:00Z", id="1", inconnu=1,
    )  # fmt: skip
    assert response.status_code == 200
    assert response.json() == before
    school.refresh_from_db()
    assert (school.city, school.currency) == ("Douala", "XAF")
    assert not SchoolSettings.objects.exists()


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("address", "x" * 200),
        ("address", "'; DROP TABLE tenants_school; --"),
        ("phone", "+237 233421567"),
        ("email", "contact@ecole.test"),
        ("head_name", "x" * 100),
        ("head_title", "x" * 50),
        ("receipt_footer", "x" * 200),
        ("default_class_capacity", 1),
        ("default_class_capacity", 32767),
        ("default_class_capacity", None),
        ("pass_threshold", 0),
        ("pass_threshold", 9.75),
        ("pass_threshold", 20),
        ("grade_step", 0.25),
        ("grade_step", 0.5),
        ("grade_step", 1),
        ("overdue_grace_days", 0),
        ("overdue_grace_days", 60),
        ("parents_see_rank", False),
        ("parents_see_class_average", False),
        ("parents_can_write", False),
        ("accepted_payment_methods", ["CHECK"]),
        ("appreciation_bands", [{"min": 0, "label": "x" * 40}]),
        ("appreciation_bands", [{"min": 20, "label": "Parfait"}, {"min": 0, "label": "Vu"}]),
    ],
)
def test_accepted_values(direction, field, value):
    response = patch(direction, **{field: value})
    assert response.status_code == 200, response.content
    assert response.json()[field] == value
    assert direction.get(URL).json()[field] == value


def band(minimum=0, label="Vu"):
    return {"min": minimum, "label": label}


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("address", "x" * 201),
        ("phone", "12"),
        ("phone", "abcdefghij"),
        ("email", "pas-un-email"),
        ("head_name", "x" * 101),
        ("head_title", "x" * 51),
        ("receipt_footer", "x" * 201),
        ("default_class_capacity", 0),
        ("default_class_capacity", 32768),
        ("default_class_capacity", 1.5),
        ("pass_threshold", -0.01),
        ("pass_threshold", 20.01),
        ("pass_threshold", 9.999),
        ("pass_threshold", None),
        ("grade_step", 0.1),
        ("grade_step", 0),
        ("grade_step", "abc"),
        ("overdue_grace_days", -1),
        ("overdue_grace_days", 61),
        ("parents_see_rank", "peut-être"),
        ("parents_can_write", None),
        ("accepted_payment_methods", []),
        ("accepted_payment_methods", ["CASH", "BITCOIN"]),
        ("accepted_payment_methods", "CASH"),
        ("accepted_payment_methods", None),
        ("appreciation_bands", []),
        ("appreciation_bands", None),
        ("appreciation_bands", "texte"),
        ("appreciation_bands", ["texte"]),
        ("appreciation_bands", [band(10)]),
        ("appreciation_bands", [band(0), band(0, "Autre")]),
        ("appreciation_bands", [band(0), band(20.5)]),
        ("appreciation_bands", [band(0), band(-1)]),
        ("appreciation_bands", [band(0), band(10.123)]),
        ("appreciation_bands", [band(0), band("10")]),
        ("appreciation_bands", [band(0), band(True)]),
        ("appreciation_bands", [band(0), {"label": "Sans note"}]),
        ("appreciation_bands", [band(0, "  ")]),
        ("appreciation_bands", [band(0, "x" * 41)]),
        ("appreciation_bands", [band(0, 5)]),
        ("appreciation_bands", [band(n) for n in range(11)]),
    ],
)
def test_refused_values(direction, field, value):
    # Un seul champ refusé annule toute la modification.
    response = patch(direction, **{"head_name": "Awa", "address": "Rue 12", field: value})
    assert response.status_code == 400
    body = response.json()
    assert list(body) == [field]
    assert all(isinstance(message, str) for message in body[field])
    assert not SchoolSettings.objects.exists()


def test_bands_and_methods_are_normalised(direction):
    bands = [band(0, " Faible "), {**band(12.5, "Bien"), "couleur": "vert"}]
    body = patch(
        direction, appreciation_bands=bands, accepted_payment_methods=["CHECK", "CASH", "CHECK"]
    ).json()
    assert body["appreciation_bands"] == [band(12.5, "Bien"), band(0, "Faible")]
    assert body["accepted_payment_methods"] == ["CASH", "CHECK"]


def test_audit_keeps_old_and_new_values(direction, school):
    patch(direction, pass_threshold=12, email="contact@ecole.test", head_title="Directeur")
    entry = AuditLog.objects.get(action="update_school_settings")
    assert entry.school == school
    assert entry.metadata["changes"] == {
        "pass_threshold": {"old": 10.0, "new": 12.0},
        "email": {"old": "", "new": "c*****t@ecole.test"},
    }
    patch(direction, pass_threshold=12.0)  # rien ne change : rien n'est journalisé
    assert AuditLog.objects.filter(action="update_school_settings").count() == 1


def test_reading_costs_one_settings_query(direction, django_assert_max_num_queries):
    with django_assert_max_num_queries(3):
        assert direction.get(URL).status_code == 200
