"""La direction et la caisse ont aussi un accès par école (SCRUM-41).

Chaque compte existant garde exactement ce qu'il avait, dans l'état où il était.
"""

from django.db import migrations, models

# `FORCE ROW LEVEL SECURITY` s'applique aussi au propriétaire des tables.
SEE_ALL_SCHOOLS = "SELECT set_config('app.bypass_rls', 'on', true)"
LINK = """
    INSERT INTO accounts_schoolaccess
        (id, user_id, school_id, role, status, is_active, created_at, updated_at)
    SELECT gen_random_uuid(), id, school_id, role, 'ACCEPTED', is_active, date_joined, now()
    FROM accounts_user WHERE role IN ('SCHOOL_ADMIN', 'CASHIER')
    ON CONFLICT DO NOTHING
"""
STOP = "SELECT set_config('app.bypass_rls', '', true)"
# Pendant un déploiement, l'ancienne version crée encore ces comptes sans accès.
FUNCTION = """
    CREATE FUNCTION staff_account_access() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
        INSERT INTO accounts_schoolaccess
            (id, user_id, school_id, role, status, is_active, created_at, updated_at)
        VALUES (gen_random_uuid(), NEW.id, NEW.school_id, NEW.role, 'ACCEPTED',
                NEW.is_active, NEW.date_joined, now())
        ON CONFLICT DO NOTHING;
        RETURN NULL;
    END $$
"""
TRIGGER = """
    CREATE TRIGGER staff_account_access AFTER INSERT ON accounts_user
    FOR EACH ROW WHEN (NEW.role IN ('SCHOOL_ADMIN', 'CASHIER'))
    EXECUTE FUNCTION staff_account_access()
"""
DROP = [
    "DROP TRIGGER staff_account_access ON accounts_user",
    "DROP FUNCTION staff_account_access()",
]
# Retour en arrière : la version précédente lit ces deux rôles sur le compte.
UNLINK = "DELETE FROM accounts_schoolaccess WHERE role IN ('SCHOOL_ADMIN', 'CASHIER')"
ROLES = ["CASHIER", "PARENT", "SCHOOL_ADMIN", "TEACHER"]


class Migration(migrations.Migration):
    dependencies = [("accounts", "0005_schoolaccess_role")]

    operations = [
        migrations.AlterField(
            model_name="schoolaccess",
            name="role",
            field=models.CharField(
                choices=[
                    ("SCHOOL_ADMIN", "Administrateur d'école"),
                    ("TEACHER", "Enseignant"),
                    ("CASHIER", "Caissier"),
                    ("PARENT", "Parent"),
                ],
                db_default="",
                max_length=20,
                verbose_name="rôle",
            ),
        ),
        migrations.RemoveConstraint(model_name="schoolaccess", name="schoolaccess_shared_role"),
        migrations.AddConstraint(
            model_name="schoolaccess",
            constraint=models.CheckConstraint(
                condition=models.Q(("role__in", ROLES)), name="schoolaccess_school_role"
            ),
        ),
        migrations.RunSQL([FUNCTION, TRIGGER], reverse_sql=DROP),
        # En dernier : PostgreSQL refuse de modifier une table dont des lignes attendent
        # encore la vérification de leurs clés étrangères.
        migrations.RunSQL(
            [SEE_ALL_SCHOOLS, LINK, STOP], reverse_sql=[SEE_ALL_SCHOOLS, UNLINK, STOP]
        ),
    ]
