"""Serializers des séquences."""

from rest_framework import serializers

from apps.academics.models import AcademicYear, Sequence
from apps.core.tenancy import TenantModelSerializer, TenantPrimaryKeyRelatedField

from ..services import check_year_not_archived


class SequenceSerializer(TenantModelSerializer):
    """Serializer pour les séquences scolaires."""

    academic_year = TenantPrimaryKeyRelatedField(
        queryset=AcademicYear.objects.all(),
        required=True,
    )
    trimester = serializers.IntegerField(read_only=True)

    class Meta:
        model = Sequence
        fields = [
            "id",
            "school",
            "academic_year",
            "number",
            "trimester",
            "start_date",
            "end_date",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "school", "trimester", "created_at", "updated_at"]
        validators = []

    def validate(self, attrs):
        year = self._validated_year(attrs)
        number, start_date, end_date = (
            attrs.get(field, getattr(self.instance, field, None))
            for field in ("number", "start_date", "end_date")
        )

        if number is not None and (number < 1 or number > 6):
            raise serializers.ValidationError(
                {"number": "Le numéro de séquence doit être compris entre 1 et 6."}
            )
        if start_date and end_date and end_date <= start_date:
            raise serializers.ValidationError(
                {"end_date": "La date de fin doit être postérieure à la date de début."}
            )
        if year and start_date and end_date:
            self._check_within_year(year, start_date, end_date)
            self._check_unique_and_disjoint(year, number, start_date, end_date)
            self._check_chronology(year, number, start_date, end_date)
        return attrs

    def _validated_year(self, attrs):
        """Année de la séquence : immuable après création, jamais archivée."""
        if self.instance is None:
            year = attrs.get("academic_year")
        else:
            year = self.instance.academic_year
            if "academic_year" in attrs and attrs["academic_year"] != year:
                raise serializers.ValidationError(
                    {"academic_year": "L'année scolaire d'une séquence ne peut pas être modifiée."}
                )
        check_year_not_archived(year)
        return year

    def _other_sequences(self, year):
        others = Sequence.objects.filter(academic_year=year)
        return others.exclude(pk=self.instance.pk) if self.instance else others

    @staticmethod
    def _check_within_year(year, start_date, end_date):
        if start_date < year.start_date:
            raise serializers.ValidationError(
                {"start_date": "La date de début doit être comprise dans l'année scolaire."}
            )
        if end_date > year.end_date:
            raise serializers.ValidationError(
                {"end_date": "La date de fin doit être comprise dans l'année scolaire."}
            )

    def _check_unique_and_disjoint(self, year, number, start_date, end_date):
        others = self._other_sequences(year)
        if others.filter(number=number).exists():
            raise serializers.ValidationError(
                {"number": "Ce numéro de séquence existe déjà pour cette année scolaire."}
            )
        if others.filter(start_date__lte=end_date, end_date__gte=start_date).exists():
            raise serializers.ValidationError(
                {
                    "non_field_errors": [
                        "Les dates chevauchent une autre séquence de cette année scolaire."
                    ]
                }
            )

    def _check_chronology(self, year, number, start_date, end_date):
        """La séquence n commence après la fin de n-1 et finit avant le début de n+1."""
        for other in self._other_sequences(year):
            if other.number < number and start_date <= other.end_date:
                msg = (
                    f"La séquence {number} doit commencer après la fin de "
                    f"la séquence {other.number}."
                )
                raise serializers.ValidationError({"start_date": msg})
            if other.number > number and end_date >= other.start_date:
                msg = (
                    f"La séquence {number} doit finir avant le début de la séquence {other.number}."
                )
                raise serializers.ValidationError({"end_date": msg})


class SequencePeriodSerializer(serializers.Serializer):
    """Schéma d'une plage de dates pour la génération des séquences."""

    start_date = serializers.DateField(required=True)
    end_date = serializers.DateField(required=True)
