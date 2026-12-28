"""Licences de départ, reprises des trois formules de `apps.tenants.plans`."""

from django.db import migrations

STARTER = [
    "students",
    "teachers",
    "grades",
    "offline_grades",
    "report_cards",
    "payments",
    "salaries",
    "financial_reports",
]
STANDARD = ["parent_space", "notices", "support_requests", "school_logo"]


def create(apps, schema_editor):
    Licence = apps.get_model("platform", "Licence")
    starter = Licence.objects.create(name="Starter", modules=STARTER)
    standard = Licence.objects.create(name="Standard", modules=STANDARD)
    standard.includes.add(starter)
    Licence.objects.create(name="Premium", modules=[]).includes.add(standard)


class Migration(migrations.Migration):
    dependencies = [("platform", "0001_initial")]

    operations = [migrations.RunPython(create, migrations.RunPython.noop)]
