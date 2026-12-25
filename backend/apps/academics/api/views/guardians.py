"""Vues des tuteurs."""

from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import filters
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ReadOnlyModelViewSet

from apps.academics.models import Guardian
from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.core.filters import StrictOrderingFilter
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin

from ..serializers import GuardianSerializer
from ..services import update_guardian


@extend_schema_view(
    list=extend_schema(summary="Lister les tuteurs de l'école"),
    retrieve=extend_schema(summary="Fiche d'un tuteur"),
)
class GuardianViewSet(TenantScopedViewSetMixin, ReadOnlyModelViewSet):
    """Tuteurs de l'école, réservés à la direction : ce sont les coordonnées de
    toutes les familles."""

    queryset = Guardian.objects.all()
    serializer_class = GuardianSerializer
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "students"
    feature_required_levels = dict.fromkeys(
        ["list", "retrieve", "partial_update"], AccessLevel.ADMIN
    )
    pagination_class = StandardPagination
    filter_backends = [filters.SearchFilter, StrictOrderingFilter]
    search_fields = ["first_name", "last_name", "phone"]
    ordering_fields = ["last_name", "first_name"]
    ordering = ["last_name", "first_name", "id"]

    @extend_schema(
        summary="Modifier la fiche d'un tuteur ou lui créer un compte",
        request=GuardianSerializer(partial=True),
        responses=GuardianSerializer,
    )
    def partial_update(self, request, pk=None):
        guardian = self.get_object()
        serializer = self.get_serializer(guardian, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        guardian, warnings = update_guardian(guardian, serializer.validated_data, request)
        return Response({**self.get_serializer(guardian).data, "warnings": warnings})
