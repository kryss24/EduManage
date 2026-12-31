"""Entrées et sorties de `/api/checks/`."""

from django.db.models import Q, TextChoices
from rest_framework import serializers

from apps.checks.details import lines_of
from apps.checks.models import Finding, FindingKind
from apps.core.clock import ClockField

Kind = FindingKind


class FindingSubject(TextChoices):
    """Ce que montre la liste : les appels, le pointage ou les absences."""

    ROLL_CALL = "ROLL_CALL", "Appel"
    CHECK_IN = "CHECK_IN", "Pointage"
    ABSENCE = "ABSENCE", "Absence"


SUBJECT_FILTERS = {
    FindingSubject.ROLL_CALL: Q(kind=Kind.MISSING_ROLL_CALL)
    | Q(kind=Kind.PHONE_CLOCK, roll_call__isnull=False),
    FindingSubject.CHECK_IN: Q(kind__in=[Kind.MISSING_CHECK_IN, Kind.WRONG_ROOM])
    | Q(kind=Kind.PHONE_CLOCK, check_in__isnull=False),
    FindingSubject.ABSENCE: Q(kind__in=[Kind.LEFT_DURING_DAY, Kind.REPEATED_ABSENCES]),
}


class FindingQuerySerializer(serializers.Serializer):
    closed = serializers.BooleanField(default=False)
    subject = serializers.ChoiceField(choices=FindingSubject.choices, required=False)


class FindingSerializer(serializers.ModelSerializer):
    time = ClockField(allow_null=True)
    who = serializers.SerializerMethodField(help_text="Élève, sinon enseignant ; vide sans l'un.")
    classroom_name = serializers.CharField(source="classroom.name", default=None, allow_null=True)
    closed_by = serializers.CharField(
        source="closed_by.get_full_name", default=None, allow_null=True
    )

    class Meta:
        model = Finding
        fields = [
            "id",
            "kind",
            "label",
            "day",
            "time",
            "who",
            "student",
            "teacher",
            "classroom",
            "classroom_name",
            "comment",
            "closed_at",
            "closed_by",
        ]
        read_only_fields = fields

    def get_who(self, finding) -> str:
        if finding.student:
            return f"{finding.student.last_name} {finding.student.first_name}"
        return str(finding.teacher or "")


class FindingDetailSerializer(FindingSerializer):
    lines = serializers.SerializerMethodField(help_text="Ce qui a été noté, quand et par qui.")

    class Meta(FindingSerializer.Meta):
        fields = [*FindingSerializer.Meta.fields, "lines"]
        read_only_fields = fields

    def get_lines(self, finding) -> list[str]:
        return lines_of(finding)


class CloseSerializer(serializers.Serializer):
    comment = serializers.CharField(max_length=300, allow_blank=True, default="")
