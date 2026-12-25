"""Serializers des rapports financiers."""

import datetime

from rest_framework import serializers

from apps.finance.dues import TUITION_STATUSES

from .payment_serializers import YearQuerySerializer
from .serializers import FeeYearSerializer

MAX_PERIOD_DAYS = 3 * 366


class ClassroomRecoverySerializer(serializers.Serializer):
    classroom = serializers.UUIDField(source="classroom.id")
    classroom_name = serializers.CharField(source="classroom.name")
    level_name = serializers.CharField(source="classroom.level.name")
    students_count = serializers.IntegerField(source="recovery.students_count")
    configured = serializers.BooleanField()
    total_expected = serializers.IntegerField(source="recovery.expected")
    total_collected = serializers.IntegerField(source="recovery.collected")
    total_remaining = serializers.IntegerField(source="recovery.remaining")
    recovery_rate = serializers.FloatField(source="recovery.rate")
    overdue_amount = serializers.IntegerField(source="recovery.overdue_amount")
    overdue_students_count = serializers.IntegerField(source="recovery.overdue_students_count")


class RecoverySerializer(serializers.Serializer):
    academic_year = serializers.UUIDField(allow_null=True)
    academic_year_label = serializers.CharField(allow_null=True)
    available_years = FeeYearSerializer(many=True)
    reference_date = serializers.DateField()
    total_expected = serializers.IntegerField(source="total.expected")
    total_collected = serializers.IntegerField(source="total.collected")
    total_remaining = serializers.IntegerField(source="total.remaining")
    overall_recovery_rate = serializers.FloatField(source="total.rate")
    classrooms = ClassroomRecoverySerializer(many=True)


class UnpaidQuerySerializer(YearQuerySerializer):
    classroom = serializers.UUIDField(required=False)
    installment_label = serializers.CharField(
        required=False, allow_blank=True, max_length=100, default=""
    )
    overdue_only = serializers.BooleanField(required=False, default=False)
    min_days_overdue = serializers.IntegerField(
        required=False, default=0, min_value=0, max_value=3650
    )
    search = serializers.CharField(required=False, allow_blank=True, max_length=100, default="")


class UnpaidRowSerializer(serializers.Serializer):
    student = serializers.UUIDField(source="account.student.id")
    matricule = serializers.CharField(source="account.student.matricule")
    student_name = serializers.SerializerMethodField()
    classroom = serializers.UUIDField(source="account.classroom.id")
    classroom_name = serializers.CharField(source="account.classroom.name")
    guardian_phone = serializers.CharField(allow_null=True)
    total_due = serializers.IntegerField(source="account.total_due")
    total_paid = serializers.IntegerField(source="account.total_paid")
    total_remaining = serializers.IntegerField(source="account.total_remaining")
    overdue_amount = serializers.IntegerField(source="account.overdue_amount")
    overdue_installments_count = serializers.SerializerMethodField()
    oldest_due_date = serializers.DateField()
    days_overdue = serializers.IntegerField()
    overall_status = serializers.ChoiceField(
        source="account.overall_status", choices=TUITION_STATUSES
    )

    def get_student_name(self, row) -> str:
        student = row.account.student
        return f"{student.last_name} {student.first_name}".strip()

    def get_overdue_installments_count(self, row) -> int:
        return len(row.account.overdue_installments)


class PeriodSerializer(serializers.Serializer):
    """Par défaut, du début du mois à aujourd'hui (`context["today"]`)."""

    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)

    def validate(self, data):
        date_to = data.get("date_to") or max(self.context["today"], data.get("date_from", _MIN))
        date_from = data.get("date_from") or date_to.replace(day=1)
        if date_from > date_to:
            raise serializers.ValidationError(
                {"date_to": ["La fin de la période précède son début."]}
            )
        if (date_to - date_from).days > MAX_PERIOD_DAYS:
            raise serializers.ValidationError(
                {"date_from": ["La période ne peut pas dépasser trois ans."]}
            )
        return {"date_from": date_from, "date_to": date_to}


_MIN = datetime.date.min


class MonthBalanceSerializer(serializers.Serializer):
    month = serializers.CharField()
    collected = serializers.IntegerField()
    salaries = serializers.IntegerField()
    balance = serializers.IntegerField()


class BalanceSerializer(serializers.Serializer):
    date_from = serializers.DateField()
    date_to = serializers.DateField()
    monthly_payroll = serializers.IntegerField()
    total_collected = serializers.IntegerField()
    total_salaries = serializers.IntegerField()
    balance = serializers.IntegerField()
    payments_count = serializers.IntegerField()
    salaries_count = serializers.IntegerField()
    months = MonthBalanceSerializer(many=True)
