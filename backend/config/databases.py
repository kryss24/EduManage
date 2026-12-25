"""Connexions PostgreSQL, selon le rôle voulu et la Row-Level Security."""

from copy import deepcopy

CACHE_ALIAS = "cache"
BYPASS_OPTION = "-c app.bypass_rls=on"


def build_databases(env, *, rls_enforced: bool) -> dict:
    """`default`, plus une connexion pour le cache quand la RLS est active.

    `DB_OWNER_COMMAND` est posé par `manage.py` pour les commandes qui créent
    des tables ou doivent tout voir.
    """
    default = env.db("DATABASE_URL", default="postgres://postgres:postgres@localhost:5432/ecole")
    owner_command = env.bool("DB_OWNER_COMMAND", default=False)
    if owner_command and env("DATABASE_MIGRATE_URL", default=""):
        default = env.db("DATABASE_MIGRATE_URL")
    databases = {"default": default}
    if rls_enforced:
        databases[CACHE_ALIAS] = deepcopy(default)
    if owner_command or not rls_enforced:
        # Les politiques existent toujours en base : sans cette option, un rôle
        # ordinaire ne verrait plus rien, y compris pendant une migration.
        options = default.setdefault("OPTIONS", {})
        options["options"] = f"{options.get('options', '')} {BYPASS_OPTION}".strip()
    return databases


class CacheRouter:
    """Le cache a sa propre connexion quand chaque requête est une transaction.

    Il compte les tentatives (limitation de débit) : dans la transaction de la
    requête, une erreur effacerait la tentative, et le compteur d'une adresse IP
    resterait verrouillé jusqu'à la réponse.
    """

    def db_for_read(self, model, **hints):
        return CACHE_ALIAS if model._meta.app_label == "django_cache" else None

    db_for_write = db_for_read
