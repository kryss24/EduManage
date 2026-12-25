"""Serializer des niveaux."""

from django.db.models import Max
from rest_framework import serializers

from apps.academics.models import Level

from .base import SchoolAwareSerializer


class LevelSerializer(SchoolAwareSerializer):
    """Serializer pour les niveaux scolaires."""

    order = serializers.IntegerField(required=False)

    class Meta:
        model = Level
        fields = [
            "id",
            "school",
            "name",
            "order",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "school", "created_at", "updated_at"]

    def validate_name(self, value):
        name = value.strip()
        school = self._get_school()
        qs = Level.objects.filter(school=school, name__iexact=name)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("Un niveau avec ce nom existe déjà pour cette école.")
        return name

    def validate_order(self, value):
        if value is not None and value <= 0:
            raise serializers.ValidationError("L'ordre doit être un entier positif supérieur à 0.")
        school = self._get_school()
        if value is not None:
            qs = Level.objects.filter(school=school, order=value)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError(
                    "Un niveau avec cet ordre existe déjà pour cette école."
                )
        return value

    def create(self, validated_data):
        if "order" not in validated_data or validated_data["order"] is None:
            school = validated_data.get("school") or self._get_school()
            max_order = (
                Level.objects.filter(school=school).aggregate(Max("order"))["order__max"] or 0
            )
            validated_data["order"] = max_order + 1
        return super().create(validated_data)
