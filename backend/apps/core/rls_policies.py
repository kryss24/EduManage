"""Politiques Row-Level Security : SQL de création et inventaire des exclusions."""

from django.db import migrations

POLICY = "tenant_isolation"

# Une école, ou plusieurs séparées par des virgules (parent relié à plusieurs écoles).
# `NULLIF` : une valeur locale à une transaction terminée est relue comme "".
# `SELECT` : évalué une seule fois par requête, pas une fois par ligne.
CURRENT_SCHOOLS = (
    "(SELECT string_to_array("
    "NULLIF(current_setting('app.current_school_id', true), ''), ',')::uuid[])"
)
BYPASS = "(SELECT current_setting('app.bypass_rls', true) = 'on')"

# Tables sans politique. Justification détaillée dans `docs/rls.md`.
EXEMPT_TABLES = {
    "accounts_user_groups": "groupes Django, non utilisés",
    "accounts_user_user_permissions": "permissions Django, non utilisées",
    "auth_group": "référentiel Django, non utilisé",
    "auth_group_permissions": "référentiel Django, non utilisé",
    "auth_permission": "référentiel Django",
    "alerts_pushdevice": "téléphone d'un compte, pour toutes ses écoles",
    "axes_accessattempt": "force brute, avant de connaître l'école",
    "axes_accessattemptexpiration": "force brute, avant de connaître l'école",
    "axes_accessfailurelog": "force brute, avant de connaître l'école",
    "axes_accesslog": "désactivée",
    "consents_termsacceptance": "version acceptée par un compte, pour toutes ses écoles",
    "django_admin_log": "administration Django, absente en production",
    "django_content_type": "référentiel Django",
    "django_session": "administration Django, absente en production",
    "platform_licence": "offres d'EduManage, sans donnée d'école",
    "platform_licence_includes": "offres d'EduManage, sans donnée d'école",
    "platform_publisher": "éditeur du site, public",
    "token_blacklist_blacklistedtoken": "jetons, lus avant de connaître l'école",
    "token_blacklist_outstandingtoken": "jetons, lus avant de connaître l'école",
}


def in_current_schools(column: str) -> str:
    # Le transtypage fait lire la sous-requête comme un tableau, pas comme des lignes.
    return f"{column} = ANY ({CURRENT_SCHOOLS}::uuid[])"


def isolate_table(table: str, column: str = "school_id") -> migrations.RunSQL:
    """Opération de migration à ajouter pour toute nouvelle table d'école.

    `FORCE` : le propriétaire de la table est soumis à la politique, lui aussi.
    """
    allowed = f"{in_current_schools(column)} OR {BYPASS}"
    return migrations.RunSQL(
        sql=[
            f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY",
            f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY",
            f"CREATE POLICY {POLICY} ON {table} USING ({allowed}) WITH CHECK ({allowed})",
        ],
        reverse_sql=[
            f"DROP POLICY {POLICY} ON {table}",
            f"ALTER TABLE {table} NO FORCE ROW LEVEL SECURITY",
            f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY",
        ],
    )


def extra_policy(table: str, name: str, rule: str) -> migrations.RunSQL:
    """Politique qui s'ajoute (« ou ») à celle de l'école."""
    return migrations.RunSQL(
        sql=f"CREATE POLICY {name} ON {table} {rule}", reverse_sql=f"DROP POLICY {name} ON {table}"
    )
