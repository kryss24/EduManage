"""Un contexte peut désigner plusieurs écoles : celles d'un même parent (SCRUM-38)."""

from django.db import migrations

from apps.core.rls_policies import BYPASS, CURRENT_SCHOOLS, POLICY, in_current_schools

ONE_SCHOOL = "(SELECT NULLIF(current_setting('app.current_school_id', true), '')::uuid)"

# Figées ici : une table créée plus tard naît déjà avec la nouvelle règle.
TABLES = [
    "academics_academicyear",
    "academics_classroom",
    "academics_classroomteacher",
    "academics_enrollment",
    "academics_guardian",
    "academics_level",
    "academics_matriculecounter",
    "academics_sequence",
    "academics_student",
    "academics_studentguardian",
    "academics_studentphoto",
    "academics_subject",
    "academics_teacher",
    "accounts_user",
    "communications_notification",
    "communications_schoolnotice",
    "communications_supportmessage",
    "communications_supportrequest",
    "core_auditlog",
    "core_idempotencyrecord",
    "finance_feeconfig",
    "finance_feeinstallment",
    "finance_payment",
    "finance_receipt",
    "finance_receiptcounter",
    "finance_salarycounter",
    "finance_salarypayment",
    "grades_classroomsequence",
    "grades_grade",
    "grades_gradeworkflowevent",
    "grades_reportcard",
    "grades_reportcardline",
    "reports_exportjob",
    "tenants_schoolimage",
    "tenants_schoolsettings",
]


def _policy(table: str, rule: str) -> str:
    return f"ALTER POLICY {POLICY} ON {table} USING ({rule}) WITH CHECK ({rule})"


def _several(table: str, column: str = "school_id") -> migrations.RunSQL:
    return migrations.RunSQL(
        sql=_policy(table, f"{in_current_schools(column)} OR {BYPASS}"),
        reverse_sql=_policy(table, f"{column} = {ONE_SCHOOL} OR {BYPASS}"),
    )


def _platform_accounts(current: str) -> str:
    return (
        "ALTER POLICY platform_accounts ON accounts_user "
        f"USING (school_id IS NULL AND {current} IS NOT NULL)"
    )


class Migration(migrations.Migration):
    dependencies = [("core", "0003_row_level_security")]

    operations = [
        *(_several(table) for table in TABLES),
        _several("tenants_school", column="id"),
        migrations.RunSQL(
            sql=_platform_accounts(CURRENT_SCHOOLS), reverse_sql=_platform_accounts(ONE_SCHOOL)
        ),
    ]
