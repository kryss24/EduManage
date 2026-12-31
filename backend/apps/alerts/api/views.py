"""Le parent active, règle, essaie et retire les alertes de ses téléphones."""

import hashlib

from django.db import transaction
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.alerts.models import PushDevice
from apps.alerts.push import DeviceGone, PushFailed, public_key, send
from apps.alerts.queue import forget_device
from apps.communications.api.access import PARENT_PERMISSIONS, validated
from apps.communications.api.parent_serializers import DoneSerializer
from apps.core.devices import device_name
from apps.core.exceptions import BusinessError
from apps.core.openapi import ERROR_BODY

from .serializers import AlertsSerializer, DeviceSerializer, DeviceWriteSerializer

CONFLICT = OpenApiResponse(ERROR_BODY, "Refus, voir `code`")
MAX_DEVICES = 5


@transaction.atomic
def _save_device(user, data: dict, name: str) -> PushDevice:
    """Un téléphone n'alerte que le dernier compte qui l'a demandé."""
    fingerprint = hashlib.sha256(data["endpoint"].encode()).hexdigest()
    known = PushDevice.objects.filter(fingerprint=fingerprint).first()
    if known and known.user_id != user.pk:
        forget_device(known)  # le choix d'affichage de l'autre compte part avec lui
    device, _created = PushDevice.objects.update_or_create(
        fingerprint=fingerprint, defaults={"user": user, "name": name, **data}
    )
    for oldest in PushDevice.objects.filter(user=user).order_by("-created_at")[MAX_DEVICES:]:
        forget_device(oldest)
    return device


class AlertViewSet(GenericViewSet):
    queryset = PushDevice.objects.all()
    serializer_class = DeviceSerializer
    permission_classes = PARENT_PERMISSIONS
    pagination_class = None
    filter_backends = []

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return PushDevice.objects.none()
        return super().get_queryset().filter(user=self.request.user)

    def get_throttles(self):
        if self.action == "test":
            self.throttle_scope = "alert_test"
        return super().get_throttles()

    @extend_schema(summary="Mes téléphones alertés", responses=AlertsSerializer)
    def show(self, request):
        data = {"public_key": public_key(), "devices": self.get_queryset()}
        return Response(AlertsSerializer(data).data)

    @extend_schema(
        summary="Activer les alertes sur ce téléphone",
        request=DeviceWriteSerializer,
        responses={201: DeviceSerializer, 409: CONFLICT},
    )
    def create(self, request):
        data = validated(DeviceWriteSerializer, request.data)
        if public_key() is None:
            raise BusinessError(
                "Les alertes ne sont pas encore disponibles.", code="alerts_unavailable"
            )
        device = _save_device(request.user, data, device_name(request))
        return Response(DeviceSerializer(device).data, status=status.HTTP_201_CREATED)

    @extend_schema(summary="Choisir ce qui s'affiche sur l'écran verrouillé")
    def partial_update(self, request, pk=None):
        serializer = DeviceSerializer(self.get_object(), data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @extend_schema(summary="Ne plus alerter ce téléphone", responses={204: None})
    def destroy(self, request, pk=None):
        forget_device(self.get_object())
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(
        summary="Envoyer un essai", request=None, responses={200: DoneSerializer, 409: CONFLICT}
    )
    def test(self, request, pk=None):
        device = self.get_object()
        if public_key() is None:
            raise BusinessError(
                "Les alertes ne sont pas encore disponibles.", code="alerts_unavailable"
            )
        try:
            send(
                device,
                title="EduManage",
                text="Essai : les alertes fonctionnent sur ce téléphone.",
                link="/parent/notifications",
                tag="test",
            )
        except (DeviceGone, PushFailed) as error:
            code = "device_gone" if isinstance(error, DeviceGone) else "push_failed"
            raise BusinessError(
                "L'essai n'est pas parti. Désactivez puis réactivez les alertes.", code=code
            ) from None
        return Response({"ok": True})
