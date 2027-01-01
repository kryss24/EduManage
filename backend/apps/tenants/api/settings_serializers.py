"""Serializer des réglages d'une école."""

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.core.clock import ClockField
from apps.tenants.models import PaymentMethod, SchoolSettings
from apps.tenants.plans import limits_for
from apps.tenants.validators import (
    MAX_BAND_LABEL_LENGTH,
    MAX_BANDS,
    MAX_GRADE,
    validate_appreciation_bands,
)

_BANDS_SCHEMA = {
    "type": "array",
    "maxItems": MAX_BANDS,
    "items": {
        "type": "object",
        "required": ["min", "label"],
        "properties": {
            "min": {"type": "number", "minimum": 0, "maximum": MAX_GRADE},
            "label": {"type": "string", "maxLength": MAX_BAND_LABEL_LENGTH},
        },
    },
}


@extend_schema_field(_BANDS_SCHEMA)
class AppreciationBandsField(serializers.JSONField):
    """Barème rangé du plus haut au plus bas ; les clés inconnues sont ignorées."""

    def run_validation(self, data=serializers.empty):
        bands = super().run_validation(data)
        cleaned = [{"min": band["min"], "label": band["label"].strip()} for band in bands]
        return sorted(cleaned, key=lambda band: band["min"], reverse=True)


@extend_schema_field({"type": "number", "enum": [0.25, 0.5, 1]})
class GradeStepField(serializers.DecimalField):
    """Nombre parmi les précisions proposées : 0,5 et 0,50 sont identiques."""

    def __init__(self, **kwargs):
        super().__init__(max_digits=3, decimal_places=2, coerce_to_string=False, **kwargs)

    def to_internal_value(self, data):
        step = super().to_internal_value(data)
        if step not in dict(SchoolSettings.GRADE_STEPS):
            raise serializers.ValidationError("Précision invalide : choisissez 0,25, 0,5 ou 1.")
        return step


class PaymentMethodsField(serializers.MultipleChoiceField):
    """Modes de paiement sans doublon, toujours dans le même ordre."""

    def to_internal_value(self, data):
        chosen = super().to_internal_value(data)
        return [method for method in PaymentMethod.values if method in chosen]

    def to_representation(self, value):
        return list(value)


class SchoolSettingsSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="school.name", read_only=True)
    city = serializers.CharField(source="school.city", read_only=True)
    currency = serializers.CharField(source="school.currency", read_only=True)
    timezone = serializers.CharField(source="school.timezone", read_only=True)
    pass_threshold = serializers.DecimalField(
        max_digits=4, decimal_places=2, min_value=0, max_value=MAX_GRADE, coerce_to_string=False
    )
    grade_step = GradeStepField()
    appreciation_bands = AppreciationBandsField(validators=[validate_appreciation_bands])
    afternoon_starts_at = ClockField()
    accepted_payment_methods = PaymentMethodsField(choices=PaymentMethod.choices, allow_empty=False)
    parent_accounts_allowed = serializers.SerializerMethodField(
        help_text="L'offre de l'école comprend l'espace parent : ses parents peuvent être invités."
    )

    class Meta:
        model = SchoolSettings
        fields = [
            "name",
            "city",
            "currency",
            "timezone",
            "parent_accounts_allowed",
            "address",
            "phone",
            "email",
            "head_name",
            "head_title",
            "default_class_capacity",
            "pass_threshold",
            "grade_step",
            "appreciation_bands",
            "accepted_payment_methods",
            "overdue_grace_days",
            "receipt_footer",
            "parents_see_rank",
            "parents_see_class_average",
            "parents_can_write",
            "roll_call_mode",
            "afternoon_starts_at",
            "late_after_minutes",
            "check_in_enabled",
            "check_in_mode",
            "check_in_opens_before",
            "check_in_late_after",
            "absence_alerts",
            "check_missing_check_in",
            "check_missing_roll_call",
            "check_wrong_room",
            "check_left_during_day",
            "check_phone_clock",
            "check_repeated_absences",
            "repeated_absence_hours",
            "uncounted_after_minutes",
            "suggest_deductions",
            "updated_at",
        ]
        read_only_fields = ["updated_at"]

    def get_parent_accounts_allowed(self, obj) -> bool:
        return limits_for(obj.school).parent_space
