"""Contexte à plusieurs écoles : exactement celles du parent, jamais une de plus."""

import pytest
from django.db import connection, transaction
from django.db.utils import ProgrammingError

from apps.academics.models import Level
from apps.accounts.models import SchoolAccess, User
from apps.core.rls import activate_school, activate_schools, current_context, school_context
from tests.factories import LevelFactory, SchoolFactory, UserFactory
from tests.rls_testkit import restricted_role

pytestmark = [pytest.mark.django_db, pytest.mark.usefixtures("enforced")]


@pytest.fixture
def schools():
    schools = [SchoolFactory() for _ in range(3)]
    for number, school in enumerate(schools):
        LevelFactory(school=school, name=f"N{number}")
    return schools


def visible():
    return sorted(Level.objects.values_list("name", flat=True))


def test_only_the_named_schools_are_visible(schools):
    with restricted_role():
        activate_schools(school.pk for school in schools[:2])
        assert visible() == ["N0", "N1"]
        before = current_context()
        with school_context(schools[1].pk):
            assert visible() == ["N1"]
        assert current_context() == before
        with pytest.raises(ProgrammingError, match="row-level security"), transaction.atomic():
            Level.objects.bulk_create([Level(school=schools[2], name="X", order=9)])
        activate_schools([])
        assert visible() == []


@pytest.mark.parametrize("role", ["PARENT", "TEACHER"])
def test_a_school_reads_a_linked_account_but_never_changes_it(schools, role):
    user = UserFactory(school=schools[0], role=role)
    with restricted_role():
        activate_school(schools[1].pk)
        assert not User.objects.filter(pk=user.pk).exists()
    SchoolAccess.objects.create(user=user, school=schools[1], status="PENDING")
    with restricted_role():
        activate_school(schools[1].pk)
        assert User.objects.filter(pk=user.pk).exists()
        assert User.objects.filter(pk=user.pk).update(first_name="x") == 0
        with connection.cursor() as cursor:
            cursor.execute("DELETE FROM accounts_user WHERE id = %s", [user.pk])
            assert cursor.rowcount == 0
        # Elle ne voit que son propre lien, pas ceux des autres écoles.
        assert SchoolAccess.objects.filter(user=user).count() == 1


def test_the_rule_is_computed_once_per_query(schools):
    """Un tableau recalculé par ligne ralentirait chaque liste."""
    activate_school(schools[0].pk)
    with restricted_role():
        activate_school(schools[0].pk)
        with connection.cursor() as cursor:
            cursor.execute("EXPLAIN SELECT * FROM academics_level")
            plan = "\n".join(row[0] for row in cursor.fetchall())
    assert "InitPlan" in plan and "SubPlan" not in plan


def test_an_older_version_still_creates_accesses(schools):
    """Elle ne connaît pas la colonne `role` : la base y met celui du compte."""
    user = UserFactory(school=schools[0], role="TEACHER")
    with connection.cursor() as cursor:
        cursor.execute(
            "INSERT INTO accounts_schoolaccess (id, user_id, school_id, status, is_active, "
            "created_at, updated_at) "
            "VALUES (gen_random_uuid(), %s, %s, 'PENDING', true, now(), now())",
            [user.pk, schools[1].pk],
        )
    assert SchoolAccess.objects.get(school=schools[1]).role == "TEACHER"


@pytest.mark.parametrize(("role", "count"), [("CASHIER", 1), ("SCHOOL_ADMIN", 1), ("TEACHER", 0)])
def test_an_older_version_still_creates_staff_accounts(schools, role, count):
    """Elle ne donne d'accès qu'aux parents et enseignants : la base le fait pour les autres."""
    user = User(email="ancien@ecole.test", role=role, school=schools[0], is_active=False)
    with restricted_role():
        activate_school(schools[0].pk)
        User.objects.bulk_create([user])
        accesses = SchoolAccess.objects.filter(user=user, role=role, status="ACCEPTED")
        assert list(accesses.values_list("school", "is_active")) == [(schools[0].pk, False)] * count
