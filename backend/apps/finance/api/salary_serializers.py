"""Serializers des salaires."""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.academics.models import Teacher
from apps.finance.models import Payment, SalaryPayment
from apps.finance.months import format_month, month_label, parse_month
from apps.payroll.models import SalaryLine
from apps.tenants.models import PaymentMethod

from .payment_serializers import full_name
from .salary_queries import PAID, UNPAID
from .serializers import AmountField


@extend_schema_field(OpenApiTypes.STR)
class MonthField(serializers.Field):
    """Mois au format `AAAA-MM`."""

    default_error_messages = {"invalid": "Mois invalide (format attendu : AAAA-MM)."}

    def to_internal_value(self, data):
        try:
            return parse_month(data)
        except (TypeError, ValueError):
            self.fail("invalid")

    def to_representation(self, value):
        return format_month(value)


class SalaryWriteSerializer(serializers.Serializer):
    teacher = serializers.UUIDField()
    month = MonthField()
    amount = AmountField(required=False, help_text="Par défaut, le salaire mensuel.")
    payment_method = serializers.ChoiceField(choices=PaymentMethod.choices)
    note = serializers.CharField(max_length=500, allow_blank=True, default="")


class PaidLineSerializer(serializers.ModelSerializer):
    """Détail figé au paiement ; aucune ligne pour un simple salaire mensuel."""

    class Meta:
        model = SalaryLine
        fields = ["kind", "label", "minutes", "rate", "amount"]
        read_only_fields = fields


class SalaryPaymentSerializer(serializers.ModelSerializer):
    """Attend un queryset de `salary_queries.salary_payments`."""

    lines = PaidLineSerializer(many=True)
    teacher_name = serializers.SerializerMethodField()
    month = MonthField()
    recorded_by_name = serializers.SerializerMethodField()
    cancelled_by_name = serializers.SerializerMethodField()
    cancellation_reason = serializers.SerializerMethodField()

    class Meta:
        model = SalaryPayment
        fields = [
            "id",
            "reference",
            "school",
            "teacher",
            "teacher_name",
            "month",
            "amount",
            "payment_method",
            "note",
            "status",
            "paid_at",
            "recorded_by_name",
            "cancelled_at",
            "cancelled_by_name",
            "cancellation_reason",
            "lines",
        ]
        read_only_fields = fields

    def get_teacher_name(self, payment) -> str:
        return full_name(payment.teacher)

    def get_recorded_by_name(self, payment) -> str:
        return full_name(payment.paid_by)

    def get_cancelled_by_name(self, payment) -> str | None:
        return full_name(payment.cancelled_by)

    def get_cancellation_reason(self, payment) -> str | None:
        return payment.cancel_reason or None


class OwnSalarySerializer(serializers.ModelSerializer):
    """Ce que voit l'enseignant. La note et les auteurs restent internes."""

    lines = PaidLineSerializer(many=True)
    month = MonthField()
    cancellation_reason = serializers.SerializerMethodField()

    class Meta:
        model = SalaryPayment
        fields = [
            "id",
            "reference",
            "month",
            "amount",
            "payment_method",
            "status",
            "paid_at",
            "cancellation_reason",
            "lines",
        ]
        read_only_fields = fields

    def get_cancellation_reason(self, payment) -> str | None:
        return payment.cancel_reason or None


class LatestSalarySerializer(serializers.ModelSerializer):
    month = MonthField()
    recorded_by_name = serializers.SerializerMethodField()

    class Meta:
        model = SalaryPayment
        fields = ["id", "reference", "month", "amount", "paid_at", "recorded_by_name"]
        read_only_fields = fields

    def get_recorded_by_name(self, payment) -> str:
        return full_name(payment.paid_by)


class TeacherSalarySerializer(serializers.ModelSerializer):
    """Attend un queryset de `salary_queries.teachers_for_month`."""

    teacher = serializers.UUIDField(source="id")
    month_status = serializers.SerializerMethodField()
    latest_payment = serializers.SerializerMethodField()

    class Meta:
        model = Teacher
        fields = [
            "teacher",
            "first_name",
            "last_name",
            "email",
            "language_section",
            "is_active",
            "monthly_salary",
            "contract_type",
            "hourly_rate",
            "month_status",
            "latest_payment",
        ]
        read_only_fields = fields

    @extend_schema_field(serializers.ChoiceField(choices=[PAID, UNPAID]))
    def get_month_status(self, teacher):
        return PAID if teacher.is_paid else UNPAID

    @extend_schema_field(LatestSalarySerializer(allow_null=True))
    def get_latest_payment(self, teacher):
        payments = teacher.month_payments
        return LatestSalarySerializer(payments[0]).data if payments else None


class TeachersQuerySerializer(serializers.Serializer):
    month = MonthField(required=False)
    status = serializers.ChoiceField(choices=[PAID, UNPAID], required=False)
    search = serializers.CharField(required=False, allow_blank=True, max_length=100, default="")


class SalaryHistoryQuerySerializer(serializers.Serializer):
    teacher = serializers.UUIDField(required=False)
    month = MonthField(required=False)
    status = serializers.ChoiceField(choices=Payment.Status.choices, required=False)


def salary_entry(payment: SalaryPayment) -> dict:
    """Salaire présenté comme une sortie, avec les clés de `PaymentSerializer`."""
    return {
        "id": str(payment.id),
        "receipt_number": payment.reference,
        "entry_type": "EXPENSE",
        "school": payment.school_id,
        "academic_year": "",
        "academic_year_label": "",
        "student": "",
        "student_matricule": payment.teacher.language_section,
        "student_name": full_name(payment.teacher),
        "classroom": "",
        "classroom_name": "Salaires",
        "installment": "",
        "installment_label": f"Salaire {month_label(payment.month)}",
        "amount": payment.amount,
        "payment_method": payment.payment_method,
        "note": payment.note,
        "status": payment.status,
        "paid_at": serializers.DateTimeField().to_representation(payment.paid_at),
        "recorded_by_name": full_name(payment.paid_by),
        "cancelled_at": payment.cancelled_at
        and serializers.DateTimeField().to_representation(payment.cancelled_at),
        "cancelled_by_name": full_name(payment.cancelled_by),
        "cancellation_reason": payment.cancel_reason or None,
    }
