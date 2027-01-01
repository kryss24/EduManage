"""Aucune migration dangereuse sans explication (docs/ci.md)."""

import pytest
from django.contrib.postgres.operations import AddIndexConcurrently
from django.db import models
from django.db.migrations import Migration, RunPython
from django.db.migrations import operations as op
from django.db.migrations.loader import MigrationLoader
from django.db.migrations.state import ProjectState

from apps.core.migration_safety import dangers

# Dernières migrations écrites avant la règle : aucune école réelle ne les a subies.
WRITTEN_BEFORE = {
    "academics": "0005_teacher_email_subject_name",
    "accounts": "0001_initial",
    "communications": "0001_initial",
    "core": "0003_row_level_security",
    "finance": "0003_salaries",
    "grades": "0003_report_card_line_appreciation",
    "reports": "0001_initial",
    "tenants": "0003_school_images",
}
# "application.migration" → pourquoi elle est sans danger. Exemple : colonne que la
# version en service n'utilise plus, ou table de quelques lignes.
ACCEPTED: dict[str, str] = {
    "academics.0008_honor_roll": "table des classes, courte ; la colonne vérifiée vient d'être "
    "ajoutée, vide partout",
    "tenants.0004_honor_roll": "une ligne par école ; la colonne vérifiée vient d'être ajoutée, "
    "avec 14 partout",
    "tenants.0006_roll_call_settings": "une ligne par école ; la colonne vérifiée vient d'être "
    "ajoutée, avec 10 partout",
    "tenants.0007_check_in_settings": "une ligne par école ; les colonnes vérifiées viennent "
    "d'être ajoutées, avec 10 et 15 partout",
    "tenants.0009_hours_and_pay": "une ligne par école ; la colonne vérifiée vient d'être "
    "ajoutée, avec 60 partout",
    "tenants.0008_alerts_and_checks": "une ligne par école ; la colonne vérifiée vient d'être "
    "ajoutée, avec 10 partout",
    "academics.0006_guardian_several_schools": "table des tuteurs, courte ; `user` y était "
    "déjà unique, donc (user, school) ne peut pas avoir de doublon",
    "academics.0007_teacher_several_schools": "table des enseignants, courte ; `user` y était "
    "déjà unique, donc (user, school) ne peut pas avoir de doublon",
    "accounts.0005_schoolaccess_role": "table des accès, une ligne par compte et par école ; "
    "(user, school) y était déjà unique, et la même migration donne un rôle à chaque ligne",
    "accounts.0006_staff_accesses": "table des accès, courte ; chaque ligne a déjà un des rôles "
    "que la nouvelle règle accepte",
}


def our_migrations():
    loader = MigrationLoader(None)
    for key, migration in sorted(loader.disk_migrations.items()):
        if migration.__module__.startswith("apps."):
            yield key, migration, loader


def test_no_dangerous_migration_without_a_reason():
    found = {}
    for (app, name), migration, loader in our_migrations():
        if name <= WRITTEN_BEFORE.get(app, ""):
            continue
        state = loader.project_state((app, name), at_end=False)
        if problems := dangers(migration, state):
            found[f"{app}.{name}"] = problems
    unexplained = {key: value for key, value in found.items() if key not in ACCEPTED}
    assert unexplained == {}, "Corriger, ou expliquer dans ACCEPTED"
    assert ACCEPTED.keys() <= found.keys(), "exception inutile dans ACCEPTED"


def test_written_before_names_real_migrations():
    names = {key for key, _, _ in our_migrations()}
    assert set(WRITTEN_BEFORE.items()) <= names


@pytest.fixture
def state():
    fields = [
        ("id", models.BigAutoField(primary_key=True)),
        ("name", models.CharField(max_length=50)),
        ("note", models.CharField(max_length=50, null=True)),
    ]
    project = ProjectState()
    op.CreateModel("Item", fields).state_forwards("demo", project)
    return project


def check(state, *operations):
    migration = Migration("0002_test", "demo")
    migration.operations = list(operations)
    return dangers(migration, state)


INDEX = models.Index(fields=["name"], name="item_name")
UNIQUE = models.UniqueConstraint(fields=["name"], name="item_unique")


@pytest.mark.parametrize(
    ("operation", "reason"),
    [
        (op.RemoveField("item", "note"), "deux livraisons"),
        (op.DeleteModel("Item"), "deux livraisons"),
        (op.RenameField("item", "note", "remark"), "deux livraisons"),
        (op.RenameModel("Item", "Thing"), "deux livraisons"),
        (op.AlterField("item", "note", models.CharField(max_length=50)), "devient obligatoire"),
        (op.AlterField("item", "name", models.CharField(max_length=20)), "change de type"),
        (op.AlterField("item", "name", models.CharField(max_length=50, unique=True)), "doublons"),
        (op.AddField("item", "code", models.CharField(null=True, unique=True)), "unique"),
        (op.AddIndex("item", INDEX), "AddIndexConcurrently"),
        (op.AddConstraint("item", UNIQUE), "toute la table"),
        (RunPython(lambda apps, editor: None), "reverse_code"),
    ],
)
def test_dangerous_operations(state, operation, reason):
    [found] = check(state, operation)
    assert reason in found


def test_safe_operations(state):
    label = models.CharField("nom affiché", max_length=50)
    assert not check(
        state,
        op.AddField("item", "comment", models.TextField(null=True)),
        op.AlterField("item", "name", label),
        AddIndexConcurrently("item", INDEX),
        RunPython(RunPython.noop, RunPython.noop),
    )


def test_a_new_table_is_empty(state):
    new = op.CreateModel("Fresh", [("id", models.BigAutoField(primary_key=True))])
    name = op.AddField("fresh", "name", models.CharField(max_length=9, unique=True))
    assert not check(
        state, new, name, op.AddIndex("fresh", INDEX), op.AddConstraint("fresh", UNIQUE)
    )
