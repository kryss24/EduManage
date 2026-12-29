"""Données des tableaux d'honneur."""

from rest_framework import serializers

from apps.academics.models import Classroom
from apps.grades.models import HonorPeriod
from apps.tenants.models import HonorRollFrequency


class MinAverageField(serializers.DecimalField):
    def __init__(self, **kwargs):
        super().__init__(
            max_digits=4,
            decimal_places=2,
            min_value=0,
            max_value=20,
            coerce_to_string=False,
            **kwargs,
        )


class HonorRollQuerySerializer(serializers.Serializer):
    classroom = serializers.UUIDField()
    period = serializers.ChoiceField(
        choices=HonorPeriod.choices,
        required=False,
        help_text="Absente : la dernière période complète.",
    )


class HonorRollTargetSerializer(serializers.Serializer):
    classroom = serializers.UUIDField()
    period = serializers.ChoiceField(choices=HonorPeriod.choices)


class HonorRollPupilSerializer(HonorRollTargetSerializer):
    student = serializers.UUIDField()


class HonorRollRemovalSerializer(HonorRollPupilSerializer):
    reason = serializers.CharField(max_length=200, help_text="Visible par la direction seulement.")


class HonorRollPeriodSerializer(serializers.Serializer):
    key = serializers.ChoiceField(choices=HonorPeriod.choices)
    label = serializers.CharField()
    is_complete = serializers.BooleanField(help_text="Toutes ses séquences sont publiées.")


class HonorRollEntrySerializer(serializers.Serializer):
    student = serializers.UUIDField()
    first_name = serializers.CharField()
    last_name = serializers.CharField()
    matricule = serializers.CharField()
    photo_url = serializers.CharField(allow_null=True)
    average = serializers.FloatField()
    rank = serializers.IntegerField(help_text="Rang dans toute la classe.")


class RemovedPupilSerializer(HonorRollEntrySerializer):
    reason = serializers.CharField()
    removed_at = serializers.DateTimeField()
    removed_by_name = serializers.CharField()


class HonorRollSerializer(serializers.Serializer):
    """`status` : `WAITING` (notes à publier), `NOT_CREATED` (liste à créer) ou `READY`."""

    classroom = serializers.UUIDField()
    classroom_name = serializers.CharField()
    academic_year_label = serializers.CharField()
    periods = HonorRollPeriodSerializer(many=True)
    period = serializers.ChoiceField(choices=HonorPeriod.choices)
    period_label = serializers.CharField()
    status = serializers.ChoiceField(choices=["WAITING", "NOT_CREATED", "READY"])
    missing_sequences = serializers.ListField(child=serializers.IntegerField())
    min_average = serializers.FloatField(help_text="Celle de cette liste.")
    current_min_average = serializers.FloatField(help_text="Celle des réglages.")
    class_size = serializers.IntegerField()
    entries = HonorRollEntrySerializer(many=True)
    removed = RemovedPupilSerializer(many=True)


class ClassMinimumSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    name = serializers.CharField(read_only=True)
    min_average = MinAverageField(
        allow_null=True, help_text="`null` : la moyenne minimale de l'école."
    )


class HonorRollSettingsSerializer(serializers.Serializer):
    """`classrooms` : classes de l'année active ; à l'envoi, seulement celles qui changent."""

    frequency = serializers.ChoiceField(choices=HonorRollFrequency.choices)
    min_average = MinAverageField()
    classrooms = ClassMinimumSerializer(many=True, max_length=200)

    def validate_classrooms(self, rows):
        school = self.context["school"]
        ids = {row["id"] for row in rows}
        known = Classroom.objects.for_school(school).filter(
            pk__in=ids, academic_year__is_active=True
        )
        if len(ids) != len(rows) or known.count() != len(ids):
            raise serializers.ValidationError("Classe inconnue, en double ou d'une autre année.")
        return rows
