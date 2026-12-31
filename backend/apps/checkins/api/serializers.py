"""Entrées et sorties de `/api/check-ins/`."""

from rest_framework import serializers

from apps.academics.models import Teacher
from apps.attendance.api.serializers import DayQuerySerializer, NamedSerializer
from apps.attendance.models import Doubt
from apps.attendance.phone_clock import PhoneTimeSerializer
from apps.checkins.models import Arrival, CheckInCorrection
from apps.checkins.shifts import STATES
from apps.core.clock import ClockField
from apps.core.tenancy import TenantPrimaryKeyRelatedField

ArrivalsQuerySerializer = DayQuerySerializer


class ScanSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=100, help_text="Ce que contient le QR de la salle.")
    phone_time = PhoneTimeSerializer(required=False, help_text="Seulement si fait sans réseau.")


class NoteSerializer(serializers.Serializer):
    teacher = TenantPrimaryKeyRelatedField(queryset=Teacher.objects.all())
    date = serializers.DateField()
    start_time = ClockField(help_text="Début prévu, comme dans la liste.")
    status = serializers.ChoiceField(choices=Arrival.choices)
    arrived_at = ClockField(required=False, allow_null=True)
    reason = serializers.CharField(max_length=200)

    def validate(self, attrs):
        if attrs["status"] == Arrival.ABSENT:
            attrs["arrived_at"] = None
        elif attrs.get("arrived_at") is None:
            raise serializers.ValidationError({"arrived_at": ["Indiquez l'heure d'arrivée."]})
        return attrs


class MonthQuerySerializer(serializers.Serializer):
    month = serializers.RegexField(r"^20\d{2}-(0[1-9]|1[0-2])$", required=False)


class ShiftSerializer(serializers.Serializer):
    """Une arrivée attendue ou notée. Attend `now` et `late_after` dans le contexte."""

    teacher = serializers.SerializerMethodField()
    date = serializers.DateField()
    start_time = ClockField()
    end_time = ClockField()
    label = serializers.CharField()
    expected_room = serializers.CharField(help_text="Vide si aucune salle n'est prévue.")
    state = serializers.SerializerMethodField()
    arrived_at = ClockField(source="check_in.arrived_at", default=None, allow_null=True)
    late_minutes = serializers.IntegerField(source="check_in.late_minutes", default=0)
    other_room = serializers.SerializerMethodField(
        help_text="Salle scannée, si ce n'est pas celle prévue."
    )
    noted_reason = serializers.SerializerMethodField(
        help_text="Motif, si l'arrivée a été notée par la direction."
    )
    doubt = serializers.SerializerMethodField(help_text="Scannée sans réseau, heure à vérifier.")

    def get_doubt(self, shift) -> serializers.ChoiceField(choices=Doubt.choices, allow_null=True):
        return (shift.check_in and shift.check_in.doubt) or None

    def get_teacher(self, shift) -> NamedSerializer:
        return {"id": str(shift.teacher.pk), "name": str(shift.teacher)}

    def get_state(self, shift) -> serializers.ChoiceField(choices=STATES):
        return shift.state(self.context["now"], self.context["late_after"])

    def get_other_room(self, shift) -> str | None:
        row = shift.check_in
        return row.scanned_room if row and row.wrong_room and row.arrived_at else None

    def get_noted_reason(self, shift) -> str | None:
        row = shift.check_in
        return row.reason if row and row.noted_by_id else None


class NoteHistorySerializer(serializers.ModelSerializer):
    teacher = serializers.CharField(source="check_in.teacher")
    date = serializers.DateField(source="check_in.date")
    start_time = ClockField(source="check_in.start_time")
    old_status = serializers.CharField(help_text="Vide : pas de pointage avant.")
    old_time = ClockField(allow_null=True)
    new_time = ClockField(allow_null=True)
    corrected_by = serializers.CharField(source="corrected_by.get_full_name")

    class Meta:
        model = CheckInCorrection
        fields = [
            "id",
            "teacher",
            "date",
            "start_time",
            "old_status",
            "old_time",
            "new_status",
            "new_time",
            "reason",
            "corrected_by",
            "created_at",
        ]


class ArrivalsSerializer(serializers.Serializer):
    """`active` faux : pointage non activé, ou absent de l'offre de l'école."""

    active = serializers.BooleanField()
    date = serializers.DateField()
    results = ShiftSerializer(many=True)
    corrections = NoteHistorySerializer(many=True, help_text="Les dix dernières de l'école.")


class PhoneSerializer(serializers.Serializer):
    name = serializers.CharField()
    linked_at = serializers.DateTimeField(source="created_at")


class TeacherMonthSerializer(serializers.Serializer):
    active = serializers.BooleanField()
    month = serializers.CharField()
    phone = PhoneSerializer(allow_null=True)
    results = ShiftSerializer(many=True, help_text="Du plus récent au plus ancien.")


class LessonHereSerializer(serializers.Serializer):
    subject = serializers.CharField(source="entry.subject.name")
    classroom = serializers.CharField(source="entry.classroom.name")
    start_time = ClockField(source="period.start_time")
    end_time = ClockField(source="period.end_time")
    room = serializers.CharField(source="room.name", default=None, allow_null=True)


class RollCallToDoSerializer(serializers.Serializer):
    classroom = NamedSerializer()
    date = serializers.DateField()
    start_time = ClockField()


class MineSerializer(serializers.Serializer):
    """`next` : l'arrivée à noter maintenant, ou la prochaine aujourd'hui."""

    active = serializers.BooleanField()
    open = serializers.BooleanField(help_text="L'enseignant peut pointer maintenant.")
    next = ShiftSerializer(allow_null=True)
    lesson = LessonHereSerializer(allow_null=True)
    roll_call = RollCallToDoSerializer(allow_null=True)
    week = ShiftSerializer(many=True, help_text="Arrivées de la semaine, les récentes d'abord.")


class RoomCodeSerializer(serializers.Serializer):
    """`code` est ce que contient le QR à imprimer."""

    id = serializers.UUIDField()
    name = serializers.CharField()
    usual_classroom = serializers.SerializerMethodField()
    code = serializers.CharField(source="qr_token.hex")
    created_at = serializers.DateTimeField(source="qr_created_at")

    def get_usual_classroom(self, room) -> str | None:
        return self.context["usual"].get(room.pk)


class RoomCodesSerializer(serializers.Serializer):
    results = RoomCodeSerializer(many=True)
