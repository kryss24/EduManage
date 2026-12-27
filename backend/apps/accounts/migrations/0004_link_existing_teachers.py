"""Chaque enseignant existant garde l'accès à son école, dans l'état où il était."""

from django.db import migrations, models

# `FORCE ROW LEVEL SECURITY` s'applique aussi au propriétaire des tables.
SEE_ALL_SCHOOLS = "SELECT set_config('app.bypass_rls', 'on', true)"
LINK = """
    INSERT INTO accounts_schoolaccess
        (id, user_id, school_id, status, is_active, created_at, updated_at)
    SELECT gen_random_uuid(), id, school_id, 'ACCEPTED', is_active, date_joined, now()
    FROM accounts_user WHERE role = 'TEACHER'
    ON CONFLICT DO NOTHING
"""
# Parents déjà reliés à une seconde école : le nom vient de la fiche de cette école.
FILL = """
    UPDATE accounts_schoolaccess AS access
    SET first_name = record.first_name, last_name = record.last_name, phone = record.phone
    FROM academics_guardian AS record
    WHERE record.user_id = access.user_id AND record.school_id = access.school_id
"""
STOP = "SELECT set_config('app.bypass_rls', '', true)"


def _typed(name, label, length):
    field = models.CharField(
        blank=True, db_default="", default="", max_length=length, verbose_name=label
    )
    return migrations.AddField(model_name="schoolaccess", name=name, field=field)


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0003_link_existing_parents"),
        ("academics", "0006_guardian_several_schools"),
    ]

    operations = [
        _typed("first_name", "prénom saisi", 150),
        _typed("last_name", "nom saisi", 150),
        _typed("phone", "téléphone saisi", 20),
        migrations.RunSQL([SEE_ALL_SCHOOLS, LINK, FILL, STOP], reverse_sql=migrations.RunSQL.noop),
    ]
