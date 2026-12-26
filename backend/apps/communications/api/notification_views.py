"""Notifications du parent connecté."""

from django.db.models import Count
from django.utils import timezone
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import mixins
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.communications.children import parent_schools
from apps.communications.models import Notification
from apps.core.pagination import StandardPagination

from .access import PARENT_PERMISSIONS, ParentScopeMixin, validated
from .parent_serializers import (
    DoneSerializer,
    NotificationSerializer,
    SchoolChoiceSerializer,
    UnreadCountSerializer,
)


@extend_schema_view(
    list=extend_schema(
        summary="Mes notifications, de la plus récente", parameters=[SchoolChoiceSerializer]
    )
)
class NotificationViewSet(ParentScopeMixin, mixins.ListModelMixin, GenericViewSet):
    queryset = Notification.objects.select_related("school").order_by("-created_at", "id")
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

    def filter_queryset(self, queryset):
        if self.action != "list":
            return queryset
        school = validated(SchoolChoiceSerializer, self.request.query_params).get("school")
        return queryset.filter(school=school) if school else queryset

    def list(self, request, *args, **kwargs):
        """Les compteurs portent sur toutes les écoles, quel que soit le filtre."""
        response = super().list(request, *args, **kwargs)
        by_school = {str(school.pk): 0 for school in parent_schools(request.user)}
        counted = self._unread().order_by().values("school").annotate(total=Count("id"))
        by_school |= {str(row["school"]): row["total"] for row in counted}
        response.data["unread_count"] = sum(by_school.values())
        response.data["unread_by_school"] = by_school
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

    @extend_schema(
        summary="Tout marquer comme lu, ou seulement une école",
        request=SchoolChoiceSerializer,
        responses=DoneSerializer,
    )
    def read_all(self, request):
        now = timezone.now()
        school = validated(SchoolChoiceSerializer, request.data).get("school")
        unread = self._unread().filter(school=school) if school else self._unread()
        unread.order_by().update(read_at=now, updated_at=now)
        return Response({"ok": True})
