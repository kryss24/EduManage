"""Entrées et sorties de `/api/badges/`."""

from rest_framework import serializers

from apps.attendance.api.serializers import NamedSerializer, PupilCardSerializer, SlotSerializer
from apps.checkins.api.serializers import ShiftSerializer


class CurrentCardSerializer(serializers.Serializer):
    code = serializers.CharField(help_text="Ce que contient le QR.")
    created_at = serializers.DateTimeField()
    last_read_at = serializers.DateTimeField(allow_null=True)


class PreviousCardSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    created_at = serializers.DateTimeField()
    ended_on = serializers.DateField()
    remark = serializers.CharField(allow_blank=True)
    replaced_by = serializers.CharField(allow_null=True)


class CardStateSerializer(serializers.Serializer):
    """`active` faux : l'offre n'a pas le scan. `current` vide : carte jamais imprimée."""

    active = serializers.BooleanField()
    current = CurrentCardSerializer(allow_null=True)
    previous = PreviousCardSerializer(many=True)


class ReplaceCardSerializer(serializers.Serializer):
    remark = serializers.CharField(max_length=200, allow_blank=True, default="")


class ClassListSerializer(NamedSerializer):
    pupils = PupilCardSerializer(many=True)


class OfflineCheckInSerializer(serializers.Serializer):
    active = serializers.BooleanField()
    opens_before = serializers.IntegerField()
    late_after = serializers.IntegerField()
    shifts = ShiftSerializer(many=True)


class OfflineSerializer(serializers.Serializer):
    """Ce que l'enseignant garde dans son téléphone pour travailler sans réseau."""

    server_time = serializers.DateTimeField()
    timezone = serializers.CharField()
    until = serializers.DateField()
    late_after_minutes = serializers.IntegerField()
    opens_before = serializers.IntegerField(help_text="Minutes avant le cours où l'appel s'ouvre.")
    slots = SlotSerializer(many=True)
    classrooms = ClassListSerializer(many=True)
    check_in = OfflineCheckInSerializer()
