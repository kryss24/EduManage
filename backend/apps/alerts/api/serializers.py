"""Téléphones du parent connecté. L'adresse d'envoi n'est jamais rendue."""

import base64
import binascii

from cryptography.hazmat.primitives.asymmetric.ec import SECP256R1, EllipticCurvePublicKey
from rest_framework import serializers

from apps.alerts.models import PushDevice
from apps.alerts.push import is_allowed


def _decoded(value: str) -> bytes:
    try:
        return base64.b64decode(value + "=" * (-len(value) % 4), altchars=b"-_", validate=True)
    except (binascii.Error, ValueError):
        return b""


class DeviceSerializer(serializers.ModelSerializer):
    class Meta:
        model = PushDevice
        fields = ["id", "name", "fingerprint", "discreet", "created_at"]
        read_only_fields = ["id", "name", "fingerprint", "created_at"]
        extra_kwargs = {
            "fingerprint": {"help_text": "SHA-256 de l'adresse : le téléphone s'y reconnaît."}
        }


class AlertsSerializer(serializers.Serializer):
    public_key = serializers.CharField(
        allow_null=True, help_text="`null` : les alertes ne sont pas configurées."
    )
    devices = DeviceSerializer(many=True)


class DeviceWriteSerializer(serializers.Serializer):
    endpoint = serializers.CharField(max_length=1000)
    p256dh = serializers.CharField(max_length=100)
    auth = serializers.CharField(max_length=40)

    def validate_endpoint(self, value):
        if not is_allowed(value):
            raise serializers.ValidationError("Ce navigateur n'est pas pris en charge.")
        return value

    def validate_p256dh(self, value):
        try:
            EllipticCurvePublicKey.from_encoded_point(SECP256R1(), _decoded(value))
        except ValueError:
            raise serializers.ValidationError("Clé invalide.") from None
        return value

    def validate_auth(self, value):
        if len(_decoded(value)) != 16:
            raise serializers.ValidationError("Secret invalide.")
        return value
