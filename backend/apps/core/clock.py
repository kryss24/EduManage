"""Heure de la journée dans l'API."""

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

TIME = "%H:%M"


# Le format `time` d'OpenAPI demande les secondes et le fuseau horaire.
@extend_schema_field({"type": "string", "pattern": "^([01][0-9]|2[0-3]):[0-5][0-9]$"})
class ClockField(serializers.TimeField):
    """Heure et minutes, `07:30`."""

    def __init__(self, **kwargs):
        super().__init__(format=TIME, input_formats=[TIME], **kwargs)
