"""Socle commun aux serializers du module."""

from rest_framework import serializers

from apps.core.tenancy import TenantModelSerializer, get_request_school


class SchoolAwareSerializer(TenantModelSerializer):
    """Serializer dont les validations ont besoin de l'école concernée."""

    def _get_school(self):
        request = self.context.get("request")
        if request:
            return get_request_school(request)
        if self.instance:
            return self.instance.school
        raise serializers.ValidationError("Impossible de déterminer l'école de la requête.")
