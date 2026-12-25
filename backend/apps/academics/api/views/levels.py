"""Vues des niveaux."""

from django.db import transaction
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework.permissions import IsAuthenticated
from rest_framework.viewsets import ModelViewSet

from apps.academics.models import Level
from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.core.audit import record_audit
from apps.core.filters import StrictOrderingFilter
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin

from ..serializers import LevelSerializer
from ..services import delete_level


@extend_schema_view(
    list=extend_schema(summary="Lister les niveaux"),
    retrieve=extend_schema(summary="Détail d'un niveau"),
    create=extend_schema(summary="Créer un niveau"),
    update=extend_schema(summary="Modifier un niveau"),
    partial_update=extend_schema(summary="Modifier partiellement un niveau"),
    destroy=extend_schema(summary="Supprimer un niveau"),
)
class LevelViewSet(TenantScopedViewSetMixin, ModelViewSet):
    """CRUD des niveaux scolaires."""

    queryset = Level.objects.all()
    serializer_class = LevelSerializer
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "classrooms"
    feature_required_levels = {
        "destroy": AccessLevel.ADMIN,
    }
    pagination_class = StandardPagination
    filter_backends = [StrictOrderingFilter]
    ordering_fields = ["order", "name"]
    ordering = ["order"]

    def perform_create(self, serializer):
        with transaction.atomic():
            instance = serializer.save(school=self.get_scoped_school())
            record_audit(
                self.request,
                action="create_level",
                entity_type="Level",
                entity_id=instance.id,
                metadata={"name": instance.name, "order": instance.order},
                school=instance.school,
            )

    def perform_update(self, serializer):
        with transaction.atomic():
            instance = serializer.save()
            record_audit(
                self.request,
                action="update_level",
                entity_type="Level",
                entity_id=instance.id,
                metadata={"name": instance.name, "order": instance.order},
                school=instance.school,
            )

    def perform_destroy(self, instance):
        delete_level(instance, request=self.request)
