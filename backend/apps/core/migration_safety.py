"""Repère les migrations dangereuses sur une base en service (docs/ci.md).

Pendant un déploiement, l'ancienne version tourne encore sur la base déjà migrée,
et une table verrouillée bloque toutes les écoles à la fois.
"""

from django.contrib.postgres.operations import AddIndexConcurrently
from django.db import connection
from django.db.migrations import Migration, operations
from django.db.migrations.state import ProjectState

BREAKS_OLD_VERSION = (
    operations.RemoveField,
    operations.DeleteModel,
    operations.RenameField,
    operations.RenameModel,
    operations.AlterModelTable,
)
OLD_VERSION = "l'ancienne version, encore en service, utilise ce nom : le faire en deux livraisons"
LOCKS = "bloque les écritures de toutes les écoles pendant l'opération"


def _same_target(old, new) -> bool:
    """Deux clés étrangères vers la même table (`OneToOneField` compris)."""
    return bool(old.remote_field and new.remote_field) and (
        str(old.remote_field.model).lower() == str(new.remote_field.model).lower()
    )


def _altered_field(operation, app: str, state: ProjectState) -> str | None:
    old = state.models[app, operation.model_name_lower].fields[operation.name]
    new = operation.field
    if old.null and not new.null:
        return f"devient obligatoire : {LOCKS}, et échoue s'il reste des lignes vides"
    if _same_target(old, new):
        pass  # même colonne : sa cible n'est pas résolue ici, son type ne peut pas l'être
    elif old.db_parameters(connection)["type"] != new.db_parameters(connection)["type"]:
        return f"change de type : {LOCKS}"
    if new.unique and not old.unique:
        return f"devient unique : {LOCKS}, et échoue s'il y a des doublons"
    return None


def _problem(operation, app: str, state: ProjectState, created: set[str]) -> str | None:
    if isinstance(operation, BREAKS_OLD_VERSION):
        return OLD_VERSION
    if isinstance(operation, operations.RunPython) and not operation.reversible:
        return "ne peut pas être annulée : donner `reverse_code` (`RunPython.noop` au besoin)"
    if getattr(operation, "model_name_lower", None) in created:
        return None  # table neuve, donc vide
    if isinstance(operation, operations.AlterField):
        return _altered_field(operation, app, state)
    if isinstance(operation, operations.AddField) and operation.field.unique:
        return f"ajoute un champ unique : {LOCKS}"
    if isinstance(operation, AddIndexConcurrently):
        return None
    if isinstance(operation, operations.AddIndex):
        return f"utiliser AddIndexConcurrently, avec `atomic = False` : sinon, {LOCKS}"
    if isinstance(operation, operations.AddConstraint):
        return f"vérifie toute la table : {LOCKS}"
    return None


def dangers(migration: Migration, state: ProjectState) -> list[str]:
    """`state` est la base juste avant cette migration."""
    state, app = state.clone(), migration.app_label
    created, found = set(), []
    for operation in migration.operations:
        if isinstance(operation, operations.CreateModel):
            created.add(operation.name_lower)
        elif reason := _problem(operation, app, state, created):
            found.append(f"{operation.describe()} — {reason}")
        operation.state_forwards(app, state)
    return found
