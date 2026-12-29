from decimal import Decimal

import django.core.validators
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('tenants', '0003_school_images'),
    ]

    operations = [
        migrations.AddField(
            model_name='schoolsettings',
            name='honor_roll_frequency',
            field=models.CharField(choices=[('SEQUENCE', 'Chaque séquence'), ('TRIMESTER', 'Chaque trimestre'), ('YEAR', 'Une fois par an')], db_default='TRIMESTER', default='TRIMESTER', max_length=9, verbose_name="remise des tableaux d'honneur"),
        ),
        migrations.AddField(
            model_name='schoolsettings',
            name='honor_roll_min_average',
            field=models.DecimalField(db_default=Decimal('14'), decimal_places=2, default=Decimal('14'), max_digits=4, validators=[django.core.validators.MinValueValidator(0), django.core.validators.MaxValueValidator(20)], verbose_name="moyenne minimale du tableau d'honneur"),
        ),
        migrations.AddConstraint(
            model_name='schoolsettings',
            constraint=models.CheckConstraint(condition=models.Q(('honor_roll_min_average__gte', 0), ('honor_roll_min_average__lte', 20)), name='settings_honor_roll_range'),
        ),
    ]
