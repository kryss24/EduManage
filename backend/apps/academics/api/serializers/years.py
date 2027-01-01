"""Serializer des années scolaires."""

from rest_framework import serializers

from apps.academics.models import AcademicYear

from ..services import YearArchivedError
from .base import SchoolAwareSerializer


class AcademicYearSerializer(SchoolAwareSerializer):
    """Serializer pour les années scolaires."""

    is_active = serializers.BooleanField(read_only=True)
    is_archived = serializers.BooleanField(read_only=True)

    class Meta:
        model = AcademicYear
        fields = [
            "id",
            "school",
            "label",
            "start_date",
            "end_date",
            "is_active",
            "is_archived",
            "debts_waived",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "school",
            "is_active",
            "is_archived",
            "debts_waived",
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):
        # Vérification année archivée en cas de modification
        if self.instance is not None and self.instance.is_archived:
            raise YearArchivedError()

        start_date = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end_date = attrs.get("end_date", getattr(self.instance, "end_date", None))
        label = attrs.get("label", getattr(self.instance, "label", None))

        if start_date and end_date and end_date <= start_date:
            raise serializers.ValidationError(
                {"end_date": "La date de fin doit être postérieure à la date de début."}
            )

        school = self._get_school()

        # Unicité du libellé par école (insensible à la casse)
        if label:
            qs = AcademicYear.objects.filter(school=school, label__iexact=label.strip())
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError(
                    {"label": "Une année scolaire avec ce libellé existe déjà pour cette école."}
                )

        # Absence de chevauchement de dates avec une autre année de l'école
        if start_date and end_date:
            overlap_qs = AcademicYear.objects.filter(
                school=school,
                start_date__lte=end_date,
                end_date__gte=start_date,
            )
            if self.instance:
                overlap_qs = overlap_qs.exclude(pk=self.instance.pk)
            if overlap_qs.exists():
                raise serializers.ValidationError(
                    {
                        "non_field_errors": [
                            "Les dates chevauchent une autre année scolaire de l'école."
                        ]
                    }
                )

        return attrs


class DebtsSerializer(serializers.Serializer):
    waived = serializers.BooleanField(help_text="Ne plus réclamer les impayés de cette année.")
