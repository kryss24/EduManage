"""Preuves au niveau SQL, avec le rôle restreint et sans passer par l'application."""

import pytest
from django.db import connection, transaction
from django.db.utils import IntegrityError, ProgrammingError

from apps.core.demo import seed_demo_data
from apps.core.management.commands.check_rls import unprotected_tables
from apps.core.rls import activate_admin, activate_school
from apps.core.rls_policies import EXEMPT_TABLES, POLICY
from apps.tenants.models import School
from tests.factories import UserFactory
from tests.rls_testkit import restricted_role

pytestmark = [pytest.mark.django_db, pytest.mark.usefixtures("enforced")]


def run(sql, params=None):
    with connection.cursor() as cursor:
        cursor.execute(sql, params)
        return cursor.fetchall() if cursor.description else cursor.rowcount


def protected_tables():
    """`{table: colonne de l'école}`."""
    rows = run("SELECT tablename FROM pg_policies WHERE policyname = %s", [POLICY])
    return {name: "id" if name == "tenants_school" else "school_id" for (name,) in rows}


def count(table, condition="true", params=None):
    return run(f"SELECT count(*) FROM {table} WHERE {condition}", params)[0][0]


@pytest.fixture
def two_schools():
    seed_demo_data("DemoPassword2026!")
    return School.objects.order_by("name")[:2]


def test_SEC_01_every_table_hides_the_other_school(two_schools):
    ours, theirs = two_schools
    tables = protected_tables()
    # Compté par le propriétaire, qui voit tout : le jeu de données est probant.
    filled = {
        table
        for table, column in tables.items()
        if count(table, f"{column} = %s", [ours.pk]) and count(table, f"{column} = %s", [theirs.pk])
    }
    assert len(filled) >= 25, sorted(tables.keys() - filled)
    with restricted_role():
        activate_school(ours.pk)
        for table, column in tables.items():
            assert count(table, f"{column} = %s", [theirs.pk]) == 0, table
            if table != "core_auditlog":  # aucun droit de modification du tout
                update = f"UPDATE {table} SET {column} = {column} WHERE {column} = %s"
                assert run(update, [theirs.pk]) == 0, table
        for table in filled:
            assert count(table) > 0, table


def test_SEC_01_nothing_can_be_deleted_in_the_other_school(two_schools):
    ours, theirs = two_schools
    with restricted_role():
        activate_school(ours.pk)
        for table, column in protected_tables().items():
            if table != "core_auditlog":  # aucun droit de suppression du tout
                assert run(f"DELETE FROM {table} WHERE {column} = %s", [theirs.pk]) == 0, table


def test_SEC_01_nothing_can_be_inserted_for_the_other_school(school, other_school):
    tables = protected_tables()
    with restricted_role():
        activate_school(school.pk)
        for table, column in tables.items():
            insert = f"INSERT INTO {table} ({column}) VALUES (%s)"
            with pytest.raises(ProgrammingError, match="row-level security"), transaction.atomic():
                run(insert, [other_school.pk])
            # Pour sa propre école, seul le contenu incomplet est refusé.
            with pytest.raises(IntegrityError), transaction.atomic():
                run(insert, [school.pk])


def test_a_row_cannot_be_moved_to_the_other_school(school, other_school):
    user = UserFactory(school=school)
    with restricted_role():
        activate_school(school.pk)
        with pytest.raises(ProgrammingError, match="row-level security"), transaction.atomic():
            run("UPDATE accounts_user SET school_id = %s WHERE id = %s", [other_school.pk, user.pk])


def test_SEC_01_without_context_nothing_is_visible(two_schools):
    UserFactory(role="SUPER_ADMIN", school=None)
    with restricted_role():
        for table in protected_tables():
            assert count(table) == 0, table
        activate_admin("maintenance")
        assert count("tenants_school") >= 2


def test_the_audit_log_cannot_be_rewritten(school):
    for statement in ("UPDATE core_auditlog SET action = 'x'", "DELETE FROM core_auditlog"):
        with restricted_role(), pytest.raises(ProgrammingError, match="denied"):
            with transaction.atomic():
                activate_school(school.pk)
                run(statement)


@pytest.mark.parametrize(
    "statement",
    [
        "ALTER TABLE accounts_user DISABLE ROW LEVEL SECURITY",
        "DROP POLICY tenant_isolation ON accounts_user",
        "TRUNCATE accounts_user CASCADE",
        "CREATE TABLE copie (id int)",
    ],
)
def test_the_application_role_cannot_remove_the_barrier(statement):
    with restricted_role(), pytest.raises(ProgrammingError), transaction.atomic():
        run(statement)


def test_no_table_is_forgotten():
    """Une nouvelle table doit recevoir `isolate_table` dans sa migration, ou
    figurer dans `EXEMPT_TABLES` avec sa raison."""
    assert unprotected_tables() == []


def test_a_forgotten_table_is_reported():
    run("ALTER TABLE grades_grade NO FORCE ROW LEVEL SECURITY")
    assert unprotected_tables() == ["grades_grade"]


def test_no_exempt_table_carries_a_school():
    rows = run(
        "SELECT table_name FROM information_schema.columns"
        " WHERE table_schema = 'public' AND column_name = 'school_id'"
    )
    assert {name for (name,) in rows}.isdisjoint(EXEMPT_TABLES)
