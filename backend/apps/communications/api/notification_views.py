"""Notifications du parent connecté."""

from django.utils import timezone
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import mixins
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.communications.models import Notification
from apps.core.pagination import StandardPagination
from apps.core.tenancy import TenantScopedViewSetMixin

from .access import PARENT_PERMISSIONS
from .parent_serializers import DoneSerializer, NotificationSerializer, UnreadCountSerializer


@extend_schema_view(list=extend_schema(summary="Mes notifications, de la plus récente"))
class NotificationViewSet(TenantScopedViewSetMixin, mixins.ListModelMixin, GenericViewSet):
    queryset = Notification.objects.order_by("-created_at", "id")
    serializer_class = NotificationSerializer
    permission_classes = PARENT_PERMISSIONS
    pagination_class = StandardPagination
    filter_backends = []

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Notification.objects.none()
        return super().get_queryset().filter(user=self.request.user)

    def _unread(self):
        return self.get_queryset().filter(read_at__isnull=True)

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        response.data["unread_count"] = self._unread().count()
        return response

    @extend_schema(
        summary="Nombre de notifications non lues (interrogation régulière)",
        responses=UnreadCountSerializer,
    )
    def unread_count(self, request):
        return Response({"unread_count": self._unread().count()})

    @extend_schema(summary="Marquer comme lue", request=None, responses=DoneSerializer)
    def read(self, request, pk=None):
        notification = self.get_object()
        if notification.read_at is None:  # la première lecture fait foi
            notification.read_at = timezone.now()
            notification.save(update_fields=["read_at", "updated_at"])
        return Response({"ok": True})

    @extend_schema(summary="Tout marquer comme lu", request=None, responses=DoneSerializer)
    def read_all(self, request):
        now = timezone.now()
        self._unread().order_by().update(read_at=now, updated_at=now)
        return Response({"ok": True})
