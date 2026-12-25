"""Vérifie que la base isole réellement les écoles. Voir `docs/rls.md`."""

from django.apps import apps
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import connection

from apps.core.rls_policies import EXEMPT_TABLES, POLICY


def unprotected_tables() -> list[str]:
    """Tables de l'application sans politique active, hors exclusions justifiées."""
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT c.relname FROM pg_class c
            JOIN pg_policy p ON p.polrelid = c.oid AND p.polname = %s
            WHERE c.relrowsecurity AND c.relforcerowsecurity
              AND c.relnamespace = 'public'::regnamespace
            """,
            [POLICY],
        )
        protected = {name for (name,) in cursor.fetchall()}
    tables = {model._meta.db_table for model in apps.get_models(include_auto_created=True)}
    return sorted(tables - protected - EXEMPT_TABLES.keys())


def role_problems() -> list[str]:
    """Raisons pour lesquelles le rôle connecté échapperait aux politiques."""
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT rolname, rolsuper, rolbypassrls, EXISTS (
                SELECT FROM pg_class
                WHERE relname = 'accounts_user' AND pg_has_role(current_user, relowner, 'MEMBER')
            )
            FROM pg_roles WHERE rolname = current_user
            """
        )
        name, is_super, bypasses, is_owner = cursor.fetchone()
    problems = []
    if is_super:
        problems.append(f"« {name} » est super-utilisateur : la RLS ne s'applique pas à lui.")
    if bypasses:
        problems.append(f"« {name} » a l'attribut BYPASSRLS.")
    if is_owner:
        problems.append(f"« {name} » possède les tables et peut retirer leurs politiques.")
    return problems


class Command(BaseCommand):
    help = "Contrôle le rôle connecté, les politiques et RLS_ENFORCED."

    def handle(self, *args, **options):
        problems = role_problems()
        problems += [f"Table sans politique : {table}." for table in unprotected_tables()]
        if not settings.RLS_ENFORCED:
            problems.append("RLS_ENFORCED est faux : l'application demande à tout voir.")
        if problems:
            raise CommandError("Isolation inactive ou incomplète.\n- " + "\n- ".join(problems))
        self.stdout.write(self.style.SUCCESS("Isolation active : rôle, tables et réglage."))
