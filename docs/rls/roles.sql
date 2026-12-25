-- Rôle applicatif restreint d'EduManage. Voir docs/rls.md.
--
-- À exécuter par le PROPRIÉTAIRE des tables, dans la base d'EduManage, après les
-- migrations. Relançable sans dommage. Aucun mot de passe ici : le définir
-- ensuite avec `\password edumanage_app` dans psql.

DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'edumanage_app') THEN
        CREATE ROLE edumanage_app LOGIN;
    END IF;
EXCEPTION WHEN duplicate_object OR unique_violation THEN
    NULL; -- créé au même instant par une autre session
END
$$;

-- Un super-utilisateur, un rôle BYPASSRLS ou un propriétaire contourne la RLS.
DO $$
BEGIN
    IF EXISTS (
        SELECT FROM pg_roles
        WHERE rolname = 'edumanage_app'
          AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication)
    ) THEN
        ALTER ROLE edumanage_app
            NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION;
    END IF;
END
$$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO edumanage_app;

-- Lire et écrire des lignes ; ni TRUNCATE, ni création ou modification de table.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO edumanage_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO edumanage_app;

-- Tables créées plus tard par ce même propriétaire (futures migrations).
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO edumanage_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO edumanage_app;

-- L'application n'écrit pas l'historique des migrations, et ne peut ni modifier
-- ni effacer le journal d'audit.
REVOKE INSERT, UPDATE, DELETE ON django_migrations FROM edumanage_app;
REVOKE UPDATE, DELETE ON core_auditlog FROM edumanage_app;
