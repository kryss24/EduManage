"""Demandes d'assistance, côté parent et côté école."""

from django.db.models import OuterRef, Subquery
from django.db.models.functions import Left
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import mixins
from rest_framework.filters import SearchFilter
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.communications.models import SupportMessage, SupportRequest
from apps.core.filters import StrictOrderingFilter
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin

from .access import PARENT_PERMISSIONS, validated
from .filters import SupportRequestFilter
from .support_serializers import (
    ParentSupportSerializer,
    ParentSupportThreadSerializer,
    SchoolSupportSerializer,
    SchoolSupportThreadSerializer,
    SupportMessageWriteSerializer,
    SupportWriteSerializer,
)
from .support_services import (
    create_support_request,
    ensure_parents_can_write,
    mark_resolved,
    write_message,
)

EXCERPT_LENGTH = 160


class SupportThreadViewSet(
    TenantScopedViewSetMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, GenericViewSet
):
    """Lecture commune : la liste donne le dernier message, le détail tout l'échange."""

    queryset = SupportRequest.objects.select_related("student", "parent")
    pagination_class = StandardPagination
    thread_serializer_class = None
    from_school = False

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return SupportRequest.objects.none()
        last = SupportMessage.objects.filter(request=OuterRef("pk")).order_by("-created_at", "-id")
        queryset = super().get_queryset()
        queryset = queryset.annotate(
            last_message=Subquery(last.values(excerpt=Left("body", EXCERPT_LENGTH))[:1])
        )
        return queryset if self.action == "list" else queryset.prefetch_related("messages__author")

    def get_serializer_class(self):
        return self.serializer_class if self.action == "list" else self.thread_serializer_class

    def _thread(self, support, status=200):
        """Relue après écriture, pour renvoyer l'échange complet."""
        support = self.get_queryset().get(pk=support.pk)
        return Response(self.thread_serializer_class(support).data, status=status)

    def _write(self, request):
        support = self.get_object()
        data = validated(SupportMessageWriteSerializer, request.data)
        return self._thread(write_message(support, data, request, from_school=self.from_school))

    def _resolve(self, request):
        return self._thread(mark_resolved(self.get_object(), request, from_school=self.from_school))


@extend_schema_view(
    list=extend_schema(summary="Mes demandes à l'école"),
    retrieve=extend_schema(summary="Une demande et son échange"),
)
class ParentSupportViewSet(SupportThreadViewSet):
    serializer_class = ParentSupportSerializer
    thread_serializer_class = ParentSupportThreadSerializer
    permission_classes = PARENT_PERMISSIONS
    filter_backends = []

    def get_throttles(self):
        scopes = {"create": "support_request", "messages": "support_message"}
        if self.action in scopes:
            self.throttle_scope = scopes[self.action]
        return super().get_throttles()

    def get_queryset(self):
        return super().get_queryset().filter(parent=self.request.user)

    @extend_schema(
        summary="Écrire à l'école",
        request=SupportWriteSerializer,
        responses={201: ParentSupportThreadSerializer},
    )
    def create(self, request):
        ensure_parents_can_write(self.get_scoped_school())
        data = validated(SupportWriteSerializer, request.data)
        return self._thread(create_support_request(request.user, data, request), status=201)

    @extend_schema(
        summary="Continuer l'échange",
        request=SupportMessageWriteSerializer,
        responses=ParentSupportThreadSerializer,
    )
    def messages(self, request, pk=None):
        ensure_parents_can_write(self.get_scoped_school())
        return self._write(request)

    @extend_schema(
        summary="C'est réglé pour moi", request=None, responses=ParentSupportThreadSerializer
    )
    def resolve(self, request, pk=None):
        return self._resolve(request)


@extend_schema_view(
    list=extend_schema(summary="Demandes des parents"),
    retrieve=extend_schema(summary="Une demande et son échange"),
)
class SchoolSupportViewSet(SupportThreadViewSet):
    """Réservé à la direction, lecture comprise."""

    serializer_class = SchoolSupportSerializer
    thread_serializer_class = SchoolSupportThreadSerializer
    from_school = True
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "communications"
    feature_required_levels = dict.fromkeys(
        ("list", "retrieve", "messages", "resolve"), AccessLevel.ADMIN
    )
    filter_backends = [DjangoFilterBackend, SearchFilter, StrictOrderingFilter]
    filterset_class = SupportRequestFilter
    search_fields = ["subject", "parent__first_name", "parent__last_name"]
    ordering_fields = ["created_at", "updated_at"]
    ordering = ["-updated_at", "id"]

    def filter_queryset(self, queryset):
        return super().filter_queryset(queryset) if self.action == "list" else queryset

    @extend_schema(
        summary="Répondre au parent",
        request=SupportMessageWriteSerializer,
        responses=SchoolSupportThreadSerializer,
    )
    def messages(self, request, pk=None):
        return self._write(request)

    @extend_schema(
        summary="C'est réglé pour l'école", request=None, responses=SchoolSupportThreadSerializer
    )
    def resolve(self, request, pk=None):
        return self._resolve(request)
