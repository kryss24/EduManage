"""Données de l'emploi du temps."""

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.academics.models import Classroom, Subject, Teacher
from apps.core.tenancy import TenantPrimaryKeyRelatedField
from apps.scheduling.models import Period, Room, TimetableChange, TimetableEntry
from apps.scheduling.weeks import STATUSES

TIME = "%H:%M"


# Le format `time` d'OpenAPI demande les secondes et le fuseau horaire.
@extend_schema_field({"type": "string", "pattern": "^([01][0-9]|2[0-3]):[0-5][0-9]$"})
class ClockField(serializers.TimeField):
    """Heure et minutes, `07:30`."""

    def __init__(self, **kwargs):
        super().__init__(format=TIME, input_formats=[TIME], **kwargs)


class PeriodSerializer(serializers.ModelSerializer):
    start_time = ClockField()
    end_time = ClockField()

    class Meta:
        model = Period
        fields = ["id", "name", "start_time", "end_time", "is_break"]
        validators = []


class RoomSerializer(serializers.ModelSerializer):
    class Meta:
        model = Room
        fields = ["id", "name", "capacity", "is_active"]


class ListedRoomSerializer(RoomSerializer):
    usual_classroom = serializers.SerializerMethodField(
        help_text="Classe qui y a le plus de cours cette année."
    )

    class Meta(RoomSerializer.Meta):
        fields = [*RoomSerializer.Meta.fields, "usual_classroom"]

    def get_usual_classroom(self, room) -> str | None:
        return self.context["usual_classrooms"].get(room.pk)


class SchoolDaysField(serializers.ListField):
    """1 : lundi, 7 : dimanche."""

    child = serializers.IntegerField(min_value=1, max_value=7)

    def __init__(self, **kwargs):
        super().__init__(min_length=1, help_text="1 : lundi, 7 : dimanche.", **kwargs)


class ScheduleSettingsSerializer(serializers.Serializer):
    school_days = SchoolDaysField()
    periods = PeriodSerializer(many=True)
    rooms = ListedRoomSerializer(many=True)


class PeriodWriteSerializer(PeriodSerializer):
    id = TenantPrimaryKeyRelatedField(
        queryset=Period.objects.select_related("school"),
        required=False,
        help_text="Absent : une nouvelle plage.",
    )


class RoomWriteSerializer(RoomSerializer):
    id = TenantPrimaryKeyRelatedField(
        queryset=Room.objects.select_related("school"),
        required=False,
        help_text="Absent : une nouvelle salle.",
    )


class ScheduleSettingsWriteSerializer(serializers.Serializer):
    """Seulement ce qui change ; le reste ne bouge pas."""

    school_days = SchoolDaysField(required=False)
    periods = PeriodWriteSerializer(many=True, required=False, max_length=50)
    deleted_periods = TenantPrimaryKeyRelatedField(
        queryset=Period.objects.select_related("school"), many=True, required=False
    )
    rooms = RoomWriteSerializer(many=True, required=False, max_length=200)


class ScopeSerializer(serializers.Serializer):
    """Une seule vue à la fois : une classe, un enseignant ou une salle."""

    classroom = TenantPrimaryKeyRelatedField(queryset=Classroom.objects.all(), required=False)
    teacher = TenantPrimaryKeyRelatedField(queryset=Teacher.objects.all(), required=False)
    room = TenantPrimaryKeyRelatedField(queryset=Room.objects.all(), required=False)

    def validate(self, attrs):
        if len({"classroom", "teacher", "room"} & set(attrs)) != 1:
            raise serializers.ValidationError(
                "Choisissez une classe, un enseignant ou une salle.", code="scope_required"
            )
        return attrs


class WeekQuerySerializer(serializers.Serializer):
    date = serializers.DateField(
        required=False, help_text="Un jour de la semaine voulue. Absente : cette semaine."
    )


class ScopedWeekQuerySerializer(WeekQuerySerializer, ScopeSerializer):
    pass


class EntrySerializer(serializers.ModelSerializer):
    classroom_name = serializers.CharField(source="classroom.name")
    subject_name = serializers.CharField(source="subject.name")
    teacher_name = serializers.CharField(source="teacher.__str__")
    room_name = serializers.CharField(source="room.name", default=None, allow_null=True)

    class Meta:
        model = TimetableEntry
        fields = [
            "id",
            "day",
            "period",
            "classroom",
            "classroom_name",
            "subject",
            "subject_name",
            "teacher",
            "teacher_name",
            "room",
            "room_name",
        ]


class EntryListSerializer(serializers.Serializer):
    results = EntrySerializer(many=True)


class EntryUpdateSerializer(serializers.Serializer):
    subject = TenantPrimaryKeyRelatedField(
        queryset=Subject.objects.select_related("classroom", "teacher")
    )
    room = TenantPrimaryKeyRelatedField(
        queryset=Room.objects.all(), allow_null=True, required=False
    )


class EntryWriteSerializer(EntryUpdateSerializer):
    """La classe et l'enseignant viennent de la matière."""

    day = serializers.IntegerField(min_value=1, max_value=7)
    period = TenantPrimaryKeyRelatedField(queryset=Period.objects.all())


class ChangeWriteSerializer(serializers.Serializer):
    entry = TenantPrimaryKeyRelatedField(
        queryset=TimetableEntry.objects.select_related(
            "academic_year", "classroom", "teacher", "room", "period", "subject"
        )
    )
    date = serializers.DateField(help_text="Date du cours prévu.")
    kind = serializers.ChoiceField(choices=TimetableChange.Kind.choices)
    substitute = TenantPrimaryKeyRelatedField(
        queryset=Teacher.objects.all(), required=False, help_text="Pour `REPLACED`."
    )
    new_date = serializers.DateField(required=False, help_text="Pour `MOVED`.")
    new_period = TenantPrimaryKeyRelatedField(
        queryset=Period.objects.all(), required=False, help_text="Pour `MOVED`."
    )
    new_room = TenantPrimaryKeyRelatedField(
        queryset=Room.objects.all(),
        required=False,
        allow_null=True,
        help_text="Pour `MOVED`. Absente : la salle habituelle.",
    )
    reason = serializers.CharField(
        max_length=200, required=False, allow_blank=True, help_text="Lu par la direction seulement."
    )

    REQUIRED = {"REPLACED": ["substitute"], "MOVED": ["new_date", "new_period"], "CANCELLED": []}
    ACCEPTED = {**REQUIRED, "MOVED": ["new_date", "new_period", "new_room"]}

    def validate(self, attrs):
        kind = attrs["kind"]
        missing = [name for name in self.REQUIRED[kind] if name not in attrs]
        if missing:
            raise serializers.ValidationError(
                {name: ["Ce champ est obligatoire."] for name in missing}
            )
        details = {"substitute", "new_date", "new_period", "new_room"}
        extra = (details & set(attrs)) - set(self.ACCEPTED[kind])
        if extra:
            raise serializers.ValidationError(
                {name: ["Ce champ ne va pas avec ce changement."] for name in sorted(extra)}
            )
        return attrs


class LessonSerializer(serializers.Serializer):
    """Cours à une date. `status` dit s'il est annulé, remplacé ou déplacé."""

    entry = serializers.UUIDField(source="entry.pk")
    date = serializers.DateField()
    period = serializers.UUIDField(source="period.pk")
    status = serializers.ChoiceField(choices=STATUSES)
    classroom_name = serializers.CharField(source="entry.classroom.name")
    subject_name = serializers.CharField(source="entry.subject.name")
    teacher_name = serializers.CharField(source="entry.teacher.__str__")
    substitute_name = serializers.SerializerMethodField()
    room_name = serializers.CharField(source="room.name", default=None, allow_null=True)
    other_date = serializers.SerializerMethodField(
        help_text="Cours déplacé : l'autre date, nouvelle ou d'origine."
    )
    other_time = serializers.SerializerMethodField(help_text="Son heure de début.")

    def get_substitute_name(self, lesson) -> str | None:
        return str(lesson.substitute) if lesson.substitute else None

    def _other_place(self, lesson):
        if lesson.status == "MOVED_AWAY":
            return lesson.change.new_date, lesson.change.new_period
        if lesson.status == "MOVED_HERE":
            return lesson.change.date, lesson.entry.period
        return None

    def get_other_date(self, lesson) -> str | None:
        place = self._other_place(lesson)
        return place and place[0].isoformat()

    def get_other_time(self, lesson) -> str | None:
        place = self._other_place(lesson)
        return place and place[1].start_time.strftime(TIME)


class DirectionLessonSerializer(LessonSerializer):
    """Avec la décision, que les parents et les enseignants ne voient pas."""

    change = serializers.UUIDField(source="change.pk", default=None, allow_null=True)
    reason = serializers.CharField(source="change.reason", default="")
    changed_by_name = serializers.CharField(
        source="change.created_by.get_full_name", default=None, allow_null=True
    )


class TeacherLessonSerializer(LessonSerializer):
    is_substitute = serializers.SerializerMethodField(help_text="Vous remplacez un collègue.")

    def get_is_substitute(self, lesson) -> bool:
        return lesson.substitute is not None and lesson.substitute == self.context.get("teacher")


class _WeekSerializer(serializers.Serializer):
    monday = serializers.DateField()
    school_days = serializers.ListField(child=serializers.IntegerField())
    periods = PeriodSerializer(many=True)


class WeekSerializer(_WeekSerializer):
    lessons = LessonSerializer(many=True)


class DirectionWeekSerializer(_WeekSerializer):
    lessons = DirectionLessonSerializer(many=True)


class TeacherWeekSerializer(_WeekSerializer):
    lessons = TeacherLessonSerializer(many=True)
