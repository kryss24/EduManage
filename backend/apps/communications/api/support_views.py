"""Demandes d'assistance, côté parent et côté école."""

from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import mixins
from rest_framework.filters import SearchFilter
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.communications.models import SupportRequest
from apps.core.filters import StrictOrderingFilter
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin

from .access import PARENT_PERMISSIONS, validated
from .filters import SupportRequestFilter
from .support_serializers import (
    ParentSupportSerializer,
    SchoolSupportSerializer,
    SupportReplySerializer,
    SupportWriteSerializer,
)
from .support_services import (
    close_support_request,
    create_support_request,
    ensure_parents_can_write,
    reply_to_support_request,
)


@extend_schema_view(list=extend_schema(summary="Mes demandes à l'école"))
class ParentSupportViewSet(TenantScopedViewSetMixin, mixins.ListModelMixin, GenericViewSet):
    queryset = SupportRequest.objects.select_related("student").order_by("-created_at", "id")
    serializer_class = ParentSupportSerializer
    permission_classes = PARENT_PERMISSIONS
    pagination_class = StandardPagination
    filter_backends = []

    def get_throttles(self):
        if self.action == "create":
            self.throttle_scope = "support_request"
        return super().get_throttles()

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return SupportRequest.objects.none()
        return super().get_queryset().filter(parent=self.request.user)

    @extend_schema(
        summary="Écrire à l'école",
        request=SupportWriteSerializer,
        responses={201: ParentSupportSerializer},
    )
    def create(self, request):
        ensure_parents_can_write(self.get_scoped_school())
        data = validated(SupportWriteSerializer, request.data)
        support = create_support_request(request.user, data, request)
        return Response(ParentSupportSerializer(support).data, status=201)


@extend_schema_view(
    list=extend_schema(summary="Demandes des parents"),
    retrieve=extend_schema(summary="Une demande"),
)
class SchoolSupportViewSet(
    TenantScopedViewSetMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, GenericViewSet
):
    """Réservé à la direction, lecture comprise."""

    queryset = SupportRequest.objects.select_related("student", "parent", "replied_by")
    serializer_class = SchoolSupportSerializer
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "communications"
    feature_required_levels = dict.fromkeys(
        ("list", "retrieve", "reply", "close"), AccessLevel.ADMIN
    )
    pagination_class = StandardPagination
    filter_backends = [DjangoFilterBackend, SearchFilter, StrictOrderingFilter]
    filterset_class = SupportRequestFilter
    search_fields = ["subject", "parent__first_name", "parent__last_name"]
    ordering_fields = ["created_at", "updated_at"]
    ordering = ["-created_at", "id"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return SupportRequest.objects.none()
        return super().get_queryset()

    def filter_queryset(self, queryset):
        return super().filter_queryset(queryset) if self.action == "list" else queryset

    @extend_schema(
        summary="Répondre, une seule fois",
        request=SupportReplySerializer,
        responses=SchoolSupportSerializer,
    )
    def reply(self, request, pk=None):
        support = self.get_object()
        text = validated(SupportReplySerializer, request.data)["reply"]
        return Response(self.get_serializer(reply_to_support_request(support, text, request)).data)

    @extend_schema(summary="Fermer une demande", request=None, responses=SchoolSupportSerializer)
    def close(self, request, pk=None):
        support = close_support_request(self.get_object(), request)
        return Response(self.get_serializer(support).data)
