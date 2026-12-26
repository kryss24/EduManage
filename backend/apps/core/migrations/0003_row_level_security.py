"""Seconde barrière entre écoles, dans la base elle-même. Voir `docs/rls.md`."""

from django.db import migrations

from apps.core.rls_policies import CURRENT_SCHOOLS, extra_policy, isolate_table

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


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0002_idempotencyrecord"),
        ("academics", "0005_teacher_email_subject_name"),
        ("accounts", "0001_initial"),
        ("communications", "0001_initial"),
        ("finance", "0003_salaries"),
        ("grades", "0003_report_card_line_appreciation"),
        ("reports", "0001_initial"),
        ("tenants", "0003_school_images"),
    ]

    operations = [
        *(isolate_table(table) for table in TABLES),
        isolate_table("tenants_school", column="id"),
        # Un super administrateur n'a pas d'école, mais son nom apparaît comme
        # auteur dans celles où il intervient. Lecture seule.
        extra_policy(
            "accounts_user",
            "platform_accounts",
            f"FOR SELECT USING (school_id IS NULL AND {CURRENT_SCHOOLS} IS NOT NULL)",
        ),
        # Écrire une trace sans école est permis (super administrateur, compte
        # inconnu) ; la relire exige un accès administratif.
        extra_policy(
            "core_auditlog", "platform_entries", "FOR INSERT WITH CHECK (school_id IS NULL)"
        ),
    ]
