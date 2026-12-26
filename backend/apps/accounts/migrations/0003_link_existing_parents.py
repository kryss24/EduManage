"""Chaque parent existant garde l'accès à son école, dans l'état où il était."""

from django.db import migrations

# `FORCE ROW LEVEL SECURITY` s'applique aussi au propriétaire des tables.
SEE_ALL_SCHOOLS = "SELECT set_config('app.bypass_rls', 'on', true)"
LINK = """
    INSERT INTO accounts_schoolaccess
        (id, user_id, school_id, status, is_active, created_at, updated_at)
    SELECT gen_random_uuid(), id, school_id, 'ACCEPTED', is_active, date_joined, now()
    FROM accounts_user WHERE role = 'PARENT'
    ON CONFLICT DO NOTHING
"""
STOP = "SELECT set_config('app.bypass_rls', '', true)"


class Migration(migrations.Migration):
    dependencies = [("accounts", "0002_schoolaccess")]

    operations = [
        migrations.RunSQL([SEE_ALL_SCHOOLS, LINK, STOP], reverse_sql=migrations.RunSQL.noop)
    ]
