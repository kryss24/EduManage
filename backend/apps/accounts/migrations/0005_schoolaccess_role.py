"""Un accès par rôle : un parent qui enseigne garde un seul compte (SCRUM-40).

Chaque accès existant prend le rôle de son compte ; personne ne gagne ni ne perd rien.
"""

from django.db import migrations, models

# `FORCE ROW LEVEL SECURITY` s'applique aussi au propriétaire des tables.
SEE_ALL_SCHOOLS = "SELECT set_config('app.bypass_rls', 'on', true)"
FILL = """
    UPDATE accounts_schoolaccess AS access SET role = account.role
    FROM accounts_user AS account
    WHERE account.id = access.user_id AND account.role IN ('PARENT', 'TEACHER')
"""
# Accès resté sur un compte devenu direction ou caisse : il ne donnait déjà rien.
CLEAN = "DELETE FROM accounts_schoolaccess WHERE role = ''"
STOP = "SELECT set_config('app.bypass_rls', '', true)"
# Pendant un déploiement, l'ancienne version crée encore des accès sans rôle.
FUNCTION = """
    CREATE FUNCTION schoolaccess_default_role() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
        SELECT role INTO NEW.role FROM accounts_user WHERE id = NEW.user_id;
        RETURN NEW;
    END $$
"""
TRIGGER = """
    CREATE TRIGGER schoolaccess_default_role BEFORE INSERT ON accounts_schoolaccess
    FOR EACH ROW WHEN (NEW.role = '') EXECUTE FUNCTION schoolaccess_default_role()
"""
DROP = [
    "DROP TRIGGER schoolaccess_default_role ON accounts_schoolaccess",
    "DROP FUNCTION schoolaccess_default_role()",
]


class Migration(migrations.Migration):
    dependencies = [("accounts", "0004_link_existing_teachers")]

    operations = [
        migrations.AddField(
            model_name="schoolaccess",
            name="role",
            field=models.CharField(
                choices=[("PARENT", "Parent"), ("TEACHER", "Enseignant")],
                db_default="",
                max_length=20,
                verbose_name="rôle",
            ),
        ),
        migrations.RunSQL(
            [SEE_ALL_SCHOOLS, FILL, CLEAN, STOP], reverse_sql=migrations.RunSQL.noop
        ),
        migrations.RunSQL([FUNCTION, TRIGGER], reverse_sql=DROP),
        migrations.RemoveConstraint(model_name="schoolaccess", name="schoolaccess_user_school"),
        migrations.AddConstraint(
            model_name="schoolaccess",
            constraint=models.UniqueConstraint(
                fields=("user", "school", "role"), name="schoolaccess_user_school_role"
            ),
        ),
        migrations.AddConstraint(
            model_name="schoolaccess",
            constraint=models.CheckConstraint(
                condition=models.Q(("role__in", ["PARENT", "TEACHER"])),
                name="schoolaccess_shared_role",
            ),
        ),
    ]
