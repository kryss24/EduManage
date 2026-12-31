"""Heure donnée par un téléphone sans réseau : elle compte, mais peut être signalée."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta

from django.utils import timezone
from rest_framework import serializers

from apps.academics.api.services.context import school_zone
from apps.core.exceptions import BusinessError
from apps.tenants.models import School

from .models import Doubt

SKEW = timedelta(minutes=5)
LATE_AFTER = timedelta(hours=48)
OLDEST = timedelta(days=30)


@dataclass(frozen=True)
class Moment:
    """`at` est à l'heure de l'école. `from_phone` faux : c'est l'heure du serveur."""

    at: datetime
    from_phone: bool = False
    doubt: str = ""


class PhoneTimeSerializer(serializers.Serializer):
    """Enregistré sans réseau : l'heure du geste, et celle de l'envoi, sur le même téléphone."""

    at = serializers.DateTimeField()
    sent_at = serializers.DateTimeField()


def moment_of(school: School, phone_time: dict | None) -> Moment:
    now, zone = timezone.now(), school_zone(school)
    if not phone_time:
        return Moment(now.astimezone(zone))
    at, sent_at = phone_time["at"], phone_time["sent_at"]
    if now - at > OLDEST:
        raise BusinessError(
            "Cet enregistrement a plus de 30 jours : voyez avec la direction.",
            code="phone_record_too_old",
        )
    doubt = ""
    if abs(now - sent_at) > SKEW or at > sent_at + SKEW:
        doubt = Doubt.CLOCK.value
    elif now - at > LATE_AFTER:
        doubt = Doubt.LATE.value
    return Moment(at.astimezone(zone), True, doubt)
