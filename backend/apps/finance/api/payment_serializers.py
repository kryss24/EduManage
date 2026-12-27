"""Serializers des paiements, des reçus et de la situation des élèves."""

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.finance.dues import TUITION_STATUSES
from apps.finance.models import Payment
from apps.finance.money import amount_in_words
from apps.tenants.models import PaymentMethod

from .serializers import AmountField, FeeYearSerializer


def full_name(user) -> str | None:
    return user and (f"{user.first_name} {user.last_name}".strip() or user.email)


class PaymentWriteSerializer(serializers.Serializer):
    student = serializers.UUIDField()
    installment = serializers.UUIDField()
    amount = AmountField()
    payment_method = serializers.ChoiceField(choices=PaymentMethod.choices)
    note = serializers.CharField(max_length=500, allow_blank=True, default="")


class CancelSerializer(serializers.Serializer):
    reason = serializers.CharField(
        min_length=5,
        max_length=500,
        error_messages={"min_length": "Précisez le motif (5 caractères au moins)."},
    )


@extend_schema_field({"type": "string", "description": "UUID, vide pour un salaire."})
class PensionIdField(serializers.UUIDField):
    """L'historique mêle pensions et salaires, qui n'ont ni élève ni classe."""


class PaymentSerializer(serializers.ModelSerializer):
    """Attend un queryset de `payment_queries.payments_visible_to`."""

    receipt_number = serializers.CharField(source="receipt.number")
    entry_type = serializers.SerializerMethodField()
    academic_year = PensionIdField(source="installment.fee_config.academic_year_id")
    academic_year_label = serializers.CharField(source="installment.fee_config.academic_year.label")
    student = PensionIdField(source="student_id")
    student_matricule = serializers.CharField(source="student.matricule")
    student_name = serializers.SerializerMethodField()
    classroom = PensionIdField(source="installment.fee_config.classroom_id")
    classroom_name = serializers.CharField(source="installment.fee_config.classroom.name")
    installment = PensionIdField(source="installment_id")
    installment_label = serializers.CharField(source="installment.label")
    recorded_by_name = serializers.SerializerMethodField()
    cancelled_by_name = serializers.SerializerMethodField()
    cancellation_reason = serializers.SerializerMethodField()

    class Meta:
        model = Payment
        fields = [
            "id",
            "receipt_number",
            "entry_type",
            "school",
            "academic_year",
            "academic_year_label",
            "student",
            "student_matricule",
            "student_name",
            "classroom",
            "classroom_name",
            "installment",
            "installment_label",
            "amount",
            "payment_method",
            "note",
            "status",
            "paid_at",
            "recorded_by_name",
            "cancelled_at",
            "cancelled_by_name",
            "cancellation_reason",
        ]
        read_only_fields = fields

    def get_entry_type(self, payment) -> str:
        return "INCOME"  # une sortie est un salaire : `salary_entry`

    def get_student_name(self, payment) -> str:
        return f"{payment.student.first_name} {payment.student.last_name}"

    def get_recorded_by_name(self, payment) -> str:
        return full_name(payment.cashier)

    def get_cancelled_by_name(self, payment) -> str | None:
        return full_name(payment.cancelled_by)

    def get_cancellation_reason(self, payment) -> str | None:
        return payment.cancel_reason or None


class ReceiptDetailSerializer(PaymentSerializer):
    """Reçu complet. `context["settings"]` : réglages de l'école."""

    integrity_code = serializers.CharField(source="receipt.integrity_code")
    amount_in_words = serializers.SerializerMethodField()
    school_name = serializers.CharField(source="school.name")
    school_city = serializers.CharField(source="school.city")
    school_timezone = serializers.CharField(source="school.timezone")
    school_address = serializers.SerializerMethodField()
    school_phone = serializers.SerializerMethodField()
    receipt_footer = serializers.SerializerMethodField()

    class Meta(PaymentSerializer.Meta):
        fields = [
            *PaymentSerializer.Meta.fields,
            "integrity_code",
            "amount_in_words",
            "school_name",
            "school_city",
            "school_timezone",
            "school_address",
            "school_phone",
            "receipt_footer",
        ]
        read_only_fields = fields

    def get_amount_in_words(self, payment) -> str:
        return amount_in_words(payment.amount)

    def get_school_address(self, payment) -> str:
        return self.context["settings"].address

    def get_school_phone(self, payment) -> str:
        return self.context["settings"].phone

    def get_receipt_footer(self, payment) -> str:
        return self.context["settings"].receipt_footer


class VerifyQuerySerializer(serializers.Serializer):
    number = serializers.CharField(max_length=20)
    code = serializers.CharField(max_length=40)


class VerificationSerializer(serializers.Serializer):
    valid = serializers.BooleanField()
    payment = PaymentSerializer(allow_null=True)


class ClassroomOptionSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    name = serializers.CharField()
    level_name = serializers.CharField(source="level.name")
    academic_year = serializers.UUIDField(source="academic_year_id")


class SummaryScopeSerializer(serializers.Serializer):
    academic_year = serializers.UUIDField(required=False)
    classroom = serializers.UUIDField(required=False)


class StudentsQuerySerializer(SummaryScopeSerializer):
    status = serializers.ChoiceField(choices=TUITION_STATUSES, required=False)
    search = serializers.CharField(required=False, allow_blank=True, max_length=100, default="")


class YearQuerySerializer(serializers.Serializer):
    academic_year = serializers.UUIDField(required=False)


class FinancialSummarySerializer(serializers.Serializer):
    academic_year = serializers.UUIDField(allow_null=True)
    available_years = FeeYearSerializer(many=True)
    classrooms = ClassroomOptionSerializer(many=True)
    school_timezone = serializers.CharField()
    reference_date = serializers.DateField()
    today_collected = serializers.IntegerField()
    month_collected = serializers.IntegerField()
    month_expenses = serializers.IntegerField()
    total_expected = serializers.IntegerField()
    total_collected = serializers.IntegerField()
    total_remaining = serializers.IntegerField()
    collection_rate = serializers.FloatField()
    overdue_amount = serializers.IntegerField()
    overdue_students_count = serializers.IntegerField()
    active_payments_count = serializers.IntegerField()
    cancelled_payments_count = serializers.IntegerField()


class AccountSerializer(serializers.Serializer):
    """Situation d'un élève (`payment_queries.Account`)."""

    student = serializers.UUIDField(source="student.id")
    matricule = serializers.CharField(source="student.matricule")
    first_name = serializers.CharField(source="student.first_name")
    last_name = serializers.CharField(source="student.last_name")
    classroom = serializers.UUIDField(source="classroom.id")
    classroom_name = serializers.CharField(source="classroom.name")
    has_fee_config = serializers.BooleanField()
    total_due = serializers.IntegerField()
    total_paid = serializers.IntegerField()
    total_remaining = serializers.IntegerField()
    overall_status = serializers.ChoiceField(choices=TUITION_STATUSES)


class AccountRowSerializer(AccountSerializer):
    overdue_installments_count = serializers.SerializerMethodField()

    def get_overdue_installments_count(self, account) -> int:
        return len(account.overdue_installments)


class AccountInstallmentSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    order = serializers.IntegerField()
    label = serializers.CharField()
    due_date = serializers.DateField()
    amount = serializers.IntegerField()
    paid_amount = serializers.IntegerField()
    remaining_amount = serializers.IntegerField()
    status = serializers.CharField()


class AccountDetailSerializer(AccountSerializer):
    academic_year = serializers.UUIDField()
    academic_year_label = serializers.CharField()
    is_year_archived = serializers.BooleanField()
    school_name = serializers.CharField()
    school_timezone = serializers.CharField()
    reference_date = serializers.DateField()
    reserved_to_direction = serializers.BooleanField(
        help_text="Son propre enfant : la caisse ne peut pas encaisser, la direction le fait."
    )
    installments = AccountInstallmentSerializer(many=True)
    payments = PaymentSerializer(many=True)

    def to_representation(self, account):
        """L'année, l'école et les paiements viennent du contexte de la vue."""
        school, year = self.context["school"], self.context["year"]
        return {
            **AccountSerializer(account).data,
            "academic_year": str(year.id),
            "academic_year_label": year.label,
            "is_year_archived": year.is_archived,
            "school_name": school.name,
            "school_timezone": school.timezone,
            "reference_date": self.context["today"].isoformat(),
            "reserved_to_direction": self.context["reserved_to_direction"],
            "installments": AccountInstallmentSerializer(account.installments, many=True).data,
            "payments": PaymentSerializer(self.context["payments"], many=True).data,
        }
