"""Serializers des pensions."""

from rest_framework import serializers

from apps.academics.models import Classroom
from apps.core.serializers import SentenceListSerializer
from apps.core.tenancy import TenantModelSerializer, TenantPrimaryKeyRelatedField
from apps.finance.models import FeeConfig, FeeInstallment
from apps.finance.money import is_valid_amount

MAX_INSTALLMENTS = 12
MAX_COPY_TARGETS = 100


class AmountField(serializers.IntegerField):
    """Montant en FCFA : un vrai entier JSON, ni `1500.0` ni `"1500"`."""

    default_error_messages = {
        "invalid": "Le montant doit être un nombre entier de francs CFA.",
        "min_value": "Le montant doit être supérieur à 0.",
    }

    def __init__(self, **kwargs):
        super().__init__(min_value=1, max_value=2_000_000_000, **kwargs)

    def to_internal_value(self, data):
        if type(data) is int and data < 0:
            self.fail("min_value")
        if not is_valid_amount(data):
            self.fail("invalid")
        return data


class FeeInstallmentSerializer(serializers.ModelSerializer):
    amount = AmountField(label="Montant")

    class Meta:
        model = FeeInstallment
        fields = ["id", "order", "label", "amount", "due_date"]
        read_only_fields = ["id", "order"]


class FeeConfigSerializer(TenantModelSerializer):
    """Pension en lecture. Attend un queryset de `queries.fee_configs`."""

    academic_year = serializers.UUIDField(source="classroom.academic_year_id", read_only=True)
    academic_year_label = serializers.CharField(
        source="classroom.academic_year.label", read_only=True
    )
    is_year_archived = serializers.BooleanField(
        source="classroom.academic_year.is_archived", read_only=True
    )
    classroom_name = serializers.CharField(source="classroom.name", read_only=True)
    level_name = serializers.CharField(source="classroom.level.name", read_only=True)
    installments = FeeInstallmentSerializer(many=True, read_only=True)

    class Meta:
        model = FeeConfig
        fields = [
            "id",
            "school",
            "academic_year",
            "academic_year_label",
            "is_year_archived",
            "classroom",
            "classroom_name",
            "level_name",
            "total_amount",
            "installments",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class StaffFeeConfigSerializer(FeeConfigSerializer):
    """Avec l'effectif et le total attendu, que les parents ne voient pas."""

    students_count = serializers.IntegerField(read_only=True)
    expected_total = serializers.SerializerMethodField(
        help_text="Montant par élève × nombre d'élèves actifs de la classe."
    )

    class Meta(FeeConfigSerializer.Meta):
        fields = [*FeeConfigSerializer.Meta.fields, "students_count", "expected_total"]
        read_only_fields = fields

    def get_expected_total(self, obj) -> int:
        return obj.total_amount * obj.students_count


class InstallmentListInput(SentenceListSerializer):
    item_label = "Tranche"


class FeeConfigWriteSerializer(serializers.Serializer):
    total_amount = AmountField()
    installments = InstallmentListInput(
        child=FeeInstallmentSerializer(), allow_empty=False, max_length=MAX_INSTALLMENTS
    )


class FeeConfigCreateSerializer(FeeConfigWriteSerializer):
    classroom = TenantPrimaryKeyRelatedField(queryset=Classroom.objects.all())


class FeeCopySerializer(serializers.Serializer):
    source_classroom = serializers.UUIDField()
    target_classrooms = serializers.ListField(
        child=serializers.UUIDField(), allow_empty=False, max_length=MAX_COPY_TARGETS
    )
    overwrite = serializers.BooleanField(default=False)


class FeeCopyResultSerializer(serializers.Serializer):
    copied_count = serializers.IntegerField()
    configs = StaffFeeConfigSerializer(many=True)


class FeeYearSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    label = serializers.CharField()
    is_active = serializers.BooleanField()
    is_archived = serializers.BooleanField()


class FeeClassroomSerializer(serializers.Serializer):
    classroom = serializers.UUIDField()
    classroom_name = serializers.CharField()
    level_name = serializers.CharField()
    level_order = serializers.IntegerField()
    students_count = serializers.IntegerField(required=False, help_text="Absent pour un parent.")
    is_configured = serializers.BooleanField()
    config = StaffFeeConfigSerializer(allow_null=True)


class FeeOverviewQuerySerializer(serializers.Serializer):
    academic_year = serializers.UUIDField(required=False, help_text="Par défaut, l'année active.")


class FeeOverviewSerializer(serializers.Serializer):
    """Documentation de la vue d'ensemble."""

    academic_year = serializers.UUIDField(allow_null=True)
    available_years = FeeYearSerializer(many=True)
    classrooms = FeeClassroomSerializer(many=True)
