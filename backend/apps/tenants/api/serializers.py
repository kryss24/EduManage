"""Serializers des écoles."""

import zoneinfo

from rest_framework import serializers

from apps.accounts.lookups import user_by_email
from apps.accounts.models import User
from apps.tenants.models import School

ALLOWED_CURRENCIES = ["XAF", "XOF", "CDF", "GNF", "EUR", "USD"]


class SchoolSerializer(serializers.ModelSerializer):
    """École vue par un `SUPER_ADMIN`."""

    currency = serializers.ChoiceField(choices=ALLOWED_CURRENCIES, default="XAF")

    class Meta:
        model = School
        fields = [
            "id",
            "name",
            "city",
            "plan",
            "currency",
            "timezone",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_timezone(self, value):
        if value not in zoneinfo.available_timezones():
            raise serializers.ValidationError("Fuseau horaire inconnu (ex. : Africa/Douala).")
        return value

    def validate_name(self, value):
        duplicates = School.objects.filter(name__iexact=value)
        if self.instance is not None:
            duplicates = duplicates.exclude(pk=self.instance.pk)
        if duplicates.exists():
            raise serializers.ValidationError("Une école porte déjà ce nom.")
        return value


class FirstAdminSerializer(serializers.ModelSerializer):
    """Premier administrateur, invité à la création de l'école."""

    class Meta:
        model = User
        fields = ["email", "first_name", "last_name", "phone"]

    def validate_email(self, value):
        """Une adresse connue recevrait une proposition : l'école naîtrait sans direction."""
        if user_by_email(value) is not None:
            raise serializers.ValidationError("Cette adresse e-mail est déjà utilisée.")
        return value


class SchoolCreateSerializer(SchoolSerializer):
    admin = FirstAdminSerializer(required=False, write_only=True)

    class Meta(SchoolSerializer.Meta):
        fields = [*SchoolSerializer.Meta.fields, "admin"]


class OwnSchoolSerializer(SchoolSerializer):
    """École vue par sa propre direction : ni l'offre ni l'état ne se modifient."""

    class Meta(SchoolSerializer.Meta):
        read_only_fields = [*SchoolSerializer.Meta.read_only_fields, "plan", "is_active"]

    def validate_name(self, value):
        # Pas de contrôle d'unicité ici : le refus révélerait à une école
        # l'existence d'une autre école cliente.
        return value
