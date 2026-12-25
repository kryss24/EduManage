"""Exécution des tests avec le rôle applicatif restreint.

La base de test appartient à un super-utilisateur, qui échappe à la RLS : sans
changement de rôle, ces tests ne prouveraient rien.
"""

from contextlib import contextmanager
from pathlib import Path

from django.conf import settings
from django.db import connection

APP_ROLE = "edumanage_app"
_CONTEXT_SQL = (
    "SET ",
    "RESET ROLE",
    "SELECT set_config(",
    "SELECT current_setting(",
    "SAVEPOINT",
    "RELEASE SAVEPOINT",
)
ROLES_SQL = Path(settings.BASE_DIR).parent / "docs" / "rls" / "roles.sql"


def create_app_role():
    """Avec le script de production lui-même."""
    with connection.cursor() as cursor:
        cursor.execute(ROLES_SQL.read_text(encoding="utf-8"))


@contextmanager
def restricted_role():
    """Rôle restreint et aucun contexte, comme une connexion neuve de l'API."""
    with connection.cursor() as cursor:
        cursor.execute("SET app.current_school_id = ''; SET app.bypass_rls = ''")
        cursor.execute(f"SET ROLE {APP_ROLE}")
    try:
        yield
    finally:
        with connection.cursor() as cursor:
            cursor.execute("RESET ROLE")


class RestrictedRoleMiddleware:
    """Chaque requête HTTP des tests passe par le rôle restreint ; les données
    préparées par le test, elles, sont écrites par le propriétaire."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        with restricted_role():
            response = self.get_response(request)
        _forget_context_queries()
        return response


def _forget_context_queries():
    """Leur nombre est fixe par requête HTTP : les tests qui bornent le nombre
    de requêtes SQL mesurent celles de la vue."""
    log = connection.queries_log
    kept = [query for query in log if not query["sql"].startswith(_CONTEXT_SQL)]
    log.clear()
    log.extend(kept)
