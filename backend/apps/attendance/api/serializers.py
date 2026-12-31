"""Entrées et sorties de `/api/attendance/`."""

from datetime import datetime

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse, extend_schema_field
from rest_framework import serializers

from apps.academics.models import Classroom, Student
from apps.attendance.models import Absence, Doubt, Justification, Mark, RollCallCorrection
from apps.attendance.phone_clock import PhoneTimeSerializer
from apps.attendance.summary import STATES
from apps.core.clock import ClockField
from apps.core.tenancy import TenantPrimaryKeyRelatedField

MAX_PUPILS = 200


class NamedSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    name = serializers.CharField()


class PupilNameSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    first_name = serializers.CharField()
    last_name = serializers.CharField()


class DayQuerySerializer(serializers.Serializer):
    date = serializers.DateField(required=False)


class SheetQuerySerializer(serializers.Serializer):
    classroom = TenantPrimaryKeyRelatedField(queryset=Classroom.objects.all())
    date = serializers.DateField()
    start_time = ClockField()


class MarkSerializer(serializers.Serializer):
    student = serializers.UUIDField()
    status = serializers.ChoiceField(choices=Mark.choices)
    late_minutes = serializers.IntegerField(min_value=0, max_value=600, default=0)

    def validate(self, attrs):
        if attrs["status"] == Mark.LATE and attrs["late_minutes"] < 1:
            raise serializers.ValidationError({"late_minutes": ["Indiquez les minutes."]})
        return attrs


class CardScanSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=100, help_text="Ce que contient le QR de la carte.")
    at = serializers.DateTimeField()


class RollCallWriteSerializer(SheetQuerySerializer):
    marks = MarkSerializer(many=True, max_length=MAX_PUPILS)
    scans = CardScanSerializer(many=True, max_length=MAX_PUPILS, default=list)
    without_card = serializers.ListField(
        child=serializers.UUIDField(),
        max_length=MAX_PUPILS,
        default=list,
        help_text="Élèves notés à la main alors que la classe scannait ses cartes.",
    )
    phone_time = PhoneTimeSerializer(required=False, help_text="Seulement si fait sans réseau.")


class CorrectionWriteSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=200)
    marks = MarkSerializer(many=True, max_length=MAX_PUPILS, allow_empty=False)


class SlotSerializer(serializers.Serializer):
    """Un appel fait (`id` rempli) ou à faire."""

    id = serializers.UUIDField(source="roll_call.pk", default=None, allow_null=True)
    classroom = NamedSerializer()
    date = serializers.DateField()
    start_time = ClockField()
    end_time = ClockField()
    label = serializers.CharField()
    teachers = serializers.SerializerMethodField()
    started = serializers.SerializerMethodField(help_text="L'appel est ouvert.")
    done_at = serializers.SerializerMethodField()
    done_by = serializers.SerializerMethodField()
    doubt = serializers.SerializerMethodField(help_text="Fait sans réseau, heure à vérifier.")
    without_card = serializers.IntegerField(
        source="roll_call.without_card", default=0, help_text="Élèves venus sans leur carte."
    )

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_teachers(self, slot):
        return [str(teacher) for teacher in slot.teachers]

    def get_started(self, slot) -> bool:
        now = self.context["now"]
        return (slot.date, slot.start_time) <= (now.date(), now.time())

    def get_done_at(self, slot) -> datetime | None:
        roll_call = slot.roll_call
        return roll_call and serializers.DateTimeField().to_representation(
            roll_call.noted_at or roll_call.created_at
        )

    def get_doubt(self, slot) -> serializers.ChoiceField(choices=Doubt.choices, allow_null=True):
        return (slot.roll_call and slot.roll_call.doubt) or None

    def get_done_by(self, slot) -> str | None:
        return slot.roll_call and slot.roll_call.done_by.get_full_name()


class DaySerializer(serializers.Serializer):
    date = serializers.DateField()
    results = SlotSerializer(many=True)


class PupilCardSerializer(PupilNameSerializer):
    """`card_code` : le contenu du QR de sa carte en service, s'il en a une."""

    photo_url = serializers.CharField(allow_null=True)
    card_code = serializers.CharField(allow_null=True)


class PupilMarkSerializer(PupilCardSerializer):
    status = serializers.ChoiceField(choices=Mark.choices)
    late_minutes = serializers.IntegerField()
    read_at = serializers.DateTimeField(allow_null=True, help_text="Heure du scan de sa carte.")
    without_card = serializers.BooleanField(help_text="Noté à la main, sans sa carte.")


class CorrectionSerializer(serializers.ModelSerializer):
    student = PupilNameSerializer()
    corrected_by = serializers.CharField(source="corrected_by.get_full_name")

    class Meta:
        model = RollCallCorrection
        fields = [
            "id",
            "student",
            "old_status",
            "old_minutes",
            "new_status",
            "new_minutes",
            "reason",
            "corrected_by",
            "created_at",
        ]


class SheetSerializer(serializers.Serializer):
    """La feuille d'appel ; `corrections` n'est rempli que pour la direction."""

    slot = SlotSerializer()
    late_after_minutes = serializers.IntegerField()
    server_time = serializers.DateTimeField()
    pupils = PupilMarkSerializer(many=True)
    corrections = CorrectionSerializer(many=True)


class AbsenceQuerySerializer(DayQuerySerializer):
    classroom = TenantPrimaryKeyRelatedField(queryset=Classroom.objects.all(), required=False)
    student = TenantPrimaryKeyRelatedField(queryset=Student.objects.all(), required=False)


class AbsenceSerializer(serializers.ModelSerializer):
    """`state` : à justifier, en attente, acceptée ou refusée."""

    student = PupilNameSerializer()
    classroom = NamedSerializer(source="roll_call.classroom")
    date = serializers.DateField(source="roll_call.date")
    start_time = ClockField(source="roll_call.start_time")
    end_time = ClockField(source="roll_call.end_time")
    label = serializers.CharField(source="roll_call.label")
    state = serializers.ChoiceField(choices=STATES)
    reason = serializers.CharField(allow_null=True, help_text="Motif accepté, sinon vide.")

    class Meta:
        model = Absence
        fields = [
            "id",
            "student",
            "classroom",
            "date",
            "start_time",
            "end_time",
            "label",
            "status",
            "late_minutes",
            "state",
            "reason",
        ]


class ReasonWriteSerializer(serializers.Serializer):
    """Motif d'un parent, pour un enfant donné par l'adresse."""

    start_date = serializers.DateField()
    end_date = serializers.DateField()
    reason = serializers.CharField(max_length=200)
    proof = serializers.FileField(required=False, help_text="Photo PNG ou JPG, 4 Mo au plus.")

    def validate(self, attrs):
        if attrs["end_date"] < attrs["start_date"]:
            raise serializers.ValidationError({"end_date": ["La fin vient avant le début."]})
        return attrs


class JustificationWriteSerializer(ReasonWriteSerializer):
    student = TenantPrimaryKeyRelatedField(queryset=Student.objects.all())


class DecisionSerializer(serializers.Serializer):
    accepted = serializers.BooleanField()
    answer = serializers.CharField(max_length=200, required=False, allow_blank=True)


class JustificationSerializer(serializers.ModelSerializer):
    student = PupilNameSerializer()
    created_by = serializers.CharField(source="created_by.get_full_name")
    has_proof = serializers.BooleanField()

    class Meta:
        model = Justification
        fields = [
            "id",
            "student",
            "start_date",
            "end_date",
            "reason",
            "status",
            "from_parent",
            "created_by",
            "created_at",
            "answer",
            "has_proof",
        ]


class ChildAbsenceSerializer(AbsenceSerializer):
    class Meta(AbsenceSerializer.Meta):
        fields = ["id", *AbsenceSerializer.Meta.fields[3:]]


class ChildReasonSerializer(JustificationSerializer):
    class Meta(JustificationSerializer.Meta):
        fields = ["id", "start_date", "end_date", "reason", "status", "answer", "has_proof"]


class ChildAttendanceSerializer(serializers.Serializer):
    """Totaux à zéro et `tracked` faux : aucun appel n'a été fait sur la période."""

    sequence = serializers.IntegerField(allow_null=True)
    tracked = serializers.BooleanField()
    absent_minutes = serializers.IntegerField()
    unjustified_minutes = serializers.IntegerField()
    late_count = serializers.IntegerField()
    can_send_reason = serializers.BooleanField()
    absences = ChildAbsenceSerializer(many=True)
    reasons = ChildReasonSerializer(many=True)


PROOF_RESPONSE = {(200, "image/jpeg"): OpenApiResponse(OpenApiTypes.BINARY)}
