"""Éditeur du site et licences."""

from rest_framework import serializers

from apps.platform.models import Licence, Publisher
from apps.platform.modules import Module


class PublisherSerializer(serializers.ModelSerializer):
    updated_at = serializers.DateTimeField(read_only=True, allow_null=True)

    class Meta:
        model = Publisher
        fields = [
            "name",
            "legal_form",
            "address",
            "city",
            "country",
            "trade_register",
            "tax_id",
            "publication_director",
            "contact_email",
            "phone",
            "host",
            "updated_at",
        ]


class LicenceSerializer(serializers.ModelSerializer):
    """`includes` est contrôlé par le service, sous verrou."""

    name = serializers.CharField(max_length=60)
    modules = serializers.ListField(
        child=serializers.ChoiceField(choices=Module.choices), required=False
    )
    includes = serializers.ListField(child=serializers.UUIDField(), required=False)

    class Meta:
        model = Licence
        fields = ["id", "name", "modules", "includes", "updated_at"]
        read_only_fields = ["id", "updated_at"]

    def validate_modules(self, value):
        return list(dict.fromkeys(value))

    def validate_includes(self, value):
        return list(dict.fromkeys(value))

    def to_representation(self, instance):
        return {
            "id": str(instance.pk),
            "name": instance.name,
            "modules": instance.modules,
            "includes": [str(licence.pk) for licence in instance.includes.all()],
            "updated_at": serializers.DateTimeField().to_representation(instance.updated_at),
        }
