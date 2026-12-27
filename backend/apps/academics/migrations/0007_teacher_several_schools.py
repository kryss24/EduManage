import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("academics", "0006_guardian_several_schools"),
        ("accounts", "0004_link_existing_teachers"),
    ]

    operations = [
        migrations.AlterField(
            model_name="teacher",
            name="user",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="teacher_profiles",
                to=settings.AUTH_USER_MODEL,
                verbose_name="compte utilisateur",
            ),
        ),
        migrations.AddConstraint(
            model_name="teacher",
            constraint=models.UniqueConstraint(
                fields=("user", "school"), name="teacher_user_school_unique"
            ),
        ),
    ]
