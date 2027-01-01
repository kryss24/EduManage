"""Entrées et sorties de `/api/payroll/`."""

from rest_framework import serializers

from apps.checkins.models import CheckIn
from apps.core.clock import ClockField
from apps.finance.api.salary_serializers import MonthField, PaidLineSerializer
from apps.payroll.models import Cause, HourCorrection, HourStatus, TeachingHour

REASON = {"max_length": 200, "allow_blank": True, "default": ""}


class MonthQuerySerializer(serializers.Serializer):
    month = MonthField(required=False, help_text="Par défaut, le mois en cours.")


class PayslipQuerySerializer(MonthQuerySerializer):
    teacher = serializers.UUIDField()


class TeacherHoursSerializer(serializers.Serializer):
    """Un vacataire et son mois ; les minutes, jamais des heures à virgule."""

    teacher = serializers.UUIDField()
    name = serializers.CharField()
    hourly_rate = serializers.IntegerField(allow_null=True)
    pending_minutes = serializers.IntegerField()
    validated_minutes = serializers.IntegerField()
    rejected_minutes = serializers.IntegerField()
    uncounted_minutes = serializers.IntegerField()
    validated_amount = serializers.IntegerField()
    paid_at = serializers.DateTimeField(allow_null=True)


class MonthHoursSerializer(serializers.Serializer):
    month = MonthField()
    teachers = TeacherHoursSerializer(many=True)


class HourCorrectionSerializer(serializers.ModelSerializer):
    is_paid = serializers.BooleanField(source="salary_id")

    class Meta:
        model = HourCorrection
        fields = ["minutes", "reason", "is_paid"]
        read_only_fields = fields


class OwnHourSerializer(serializers.ModelSerializer):
    """Ce que l'enseignant lit de ses propres heures."""

    start_time = ClockField()
    end_time = ClockField()
    cause = serializers.ChoiceField(choices=Cause.choices, allow_blank=True)
    cause_label = serializers.CharField(source="get_cause_display")
    is_paid = serializers.BooleanField(source="salary_id")
    correction = HourCorrectionSerializer(default=None, allow_null=True)

    class Meta:
        model = TeachingHour
        fields = [
            "id",
            "date",
            "start_time",
            "end_time",
            "minutes",
            "subject_name",
            "classroom_name",
            "room_name",
            "status",
            "cause",
            "cause_label",
            "reason",
            "is_paid",
            "correction",
        ]
        read_only_fields = fields


class HourSerializer(OwnHourSerializer):
    """`evidence` (contexte) : le pointage et l'appel du mois."""

    arrived_at = serializers.SerializerMethodField(help_text="`HH:MM`, vide sans arrivée.")
    late_minutes = serializers.SerializerMethodField()
    wrong_room = serializers.SerializerMethodField(help_text="Salle scannée si c'est une autre.")
    roll_call_at = serializers.SerializerMethodField(help_text="`HH:MM`, vide sans appel.")
    decided_by = serializers.CharField(
        source="decided_by.get_full_name", default=None, allow_null=True
    )

    class Meta(OwnHourSerializer.Meta):
        fields = [
            *OwnHourSerializer.Meta.fields,
            "arrived_at",
            "late_minutes",
            "wrong_room",
            "roll_call_at",
            "decided_by",
            "decided_at",
        ]
        read_only_fields = fields

    def _check_in(self, hour) -> CheckIn | None:
        return self.context["evidence"].check_in(hour.teacher_id, hour)

    def get_arrived_at(self, hour) -> str:
        row = self._check_in(hour)
        return f"{row.arrived_at:%H:%M}" if row and row.arrived_at else ""

    def get_late_minutes(self, hour) -> int:
        """Retard sur ce cours, quand l'arrivée en est un pour l'école."""
        row = self._check_in(hour)
        if row is None or row.start_time != hour.start_time:
            return 0
        return row.late_minutes

    def get_wrong_room(self, hour) -> str:
        row = self._check_in(hour)
        return row.scanned_room if row and row.wrong_room else ""

    def get_roll_call_at(self, hour) -> str:
        call = self.context["evidence"].roll_call(hour)
        return self.context["clock"](call.noted_at or call.created_at) if call else ""


class TeacherHoursMonthSerializer(MonthQuerySerializer):
    month = MonthField()
    summary = TeacherHoursSerializer()
    hours = HourSerializer(many=True)


class OwnMonthSerializer(serializers.Serializer):
    """`summary` vide : pas de suivi d'heures pour ce mois ou ce contrat."""

    month = MonthField()
    summary = TeacherHoursSerializer(allow_null=True)
    hours = OwnHourSerializer(many=True)


class HourDecisionSerializer(serializers.Serializer):
    hours = serializers.ListField(child=serializers.UUIDField(), min_length=1, max_length=300)
    status = serializers.ChoiceField(
        choices=[s for s in HourStatus.choices if s[0] != HourStatus.NOT_COUNTED],
        help_text="`PENDING` : revenir sur la décision.",
    )
    reason = serializers.CharField(**REASON, help_text="Obligatoire pour un rejet.")

    def validate(self, attrs):
        if attrs["status"] == HourStatus.REJECTED and not attrs["reason"]:
            raise serializers.ValidationError({"reason": ["Indiquez le motif du rejet."]})
        return attrs


class ReasonSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=200)


class DeductionWriteSerializer(serializers.Serializer):
    month = MonthField()
    amount = serializers.IntegerField(min_value=0, max_value=2_000_000_000)
    reason = serializers.CharField(**REASON, help_text="Obligatoire si le montant n'est pas nul.")

    def validate(self, attrs):
        if attrs["amount"] and not attrs["reason"]:
            raise serializers.ValidationError({"reason": ["Indiquez le motif de la retenue."]})
        return attrs


class MissedLessonSerializer(serializers.ModelSerializer):
    start_time = ClockField()
    cause_label = serializers.CharField(source="get_cause_display")

    class Meta:
        model = TeachingHour
        fields = ["date", "start_time", "minutes", "subject_name", "classroom_name", "cause_label"]
        read_only_fields = fields


class LateArrivalSerializer(serializers.ModelSerializer):
    start_time = ClockField()

    class Meta:
        model = CheckIn
        fields = ["date", "start_time", "late_minutes"]
        read_only_fields = fields


class StatementSerializer(serializers.Serializer):
    teacher = serializers.UUIDField(source="teacher.pk")
    name = serializers.CharField(source="teacher")
    monthly_salary = serializers.IntegerField(source="teacher.monthly_salary", allow_null=True)
    planned_minutes = serializers.IntegerField()
    missed_minutes = serializers.IntegerField()
    late_minutes = serializers.IntegerField()
    missed = MissedLessonSerializer(many=True)
    late = LateArrivalSerializer(many=True)
    proposed = serializers.IntegerField(help_text="0 si l'école ne propose pas de retenue.")
    deduction = serializers.IntegerField(
        source="deduction.amount", default=None, allow_null=True, help_text="Vide : à décider."
    )
    deduction_reason = serializers.CharField(source="deduction.reason", default="")
    is_paid = serializers.BooleanField()


class MonthStatementsSerializer(serializers.Serializer):
    month = MonthField()
    suggests_deductions = serializers.BooleanField()
    teachers = StatementSerializer(many=True)


class PayslipSerializer(serializers.Serializer):
    """Ce que montre la fenêtre de paiement."""

    month = MonthField()
    is_hourly = serializers.BooleanField(help_text="Montant imposé par les heures validées.")
    lines = PaidLineSerializer(many=True)
    total = serializers.IntegerField(allow_null=True)
    pending_minutes = serializers.IntegerField(help_text="Non nul : le paiement est refusé.")
