"""Vues des séquences."""

from django.db import transaction
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework.permissions import IsAuthenticated
from rest_framework.viewsets import ModelViewSet

from apps.academics.models import Sequence
from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.core.audit import record_audit
from apps.core.filters import StrictOrderingFilter
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin

from ..filters import SequenceFilter
from ..serializers import SequenceSerializer
from ..services import YearArchivedError, delete_sequence


@extend_schema_view(
    list=extend_schema(summary="Lister les séquences"),
    retrieve=extend_schema(summary="Détail d'une séquence"),
    create=extend_schema(summary="Créer une séquence"),
    update=extend_schema(summary="Modifier une séquence"),
    partial_update=extend_schema(summary="Modifier partiellement une séquence"),
    destroy=extend_schema(summary="Supprimer une séquence"),
)
class SequenceViewSet(TenantScopedViewSetMixin, ModelViewSet):
    """CRUD des séquences scolaires."""

    queryset = Sequence.objects.select_related("academic_year").all()
    serializer_class = SequenceSerializer
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "classrooms"
    feature_required_levels = {
        "destroy": AccessLevel.ADMIN,
    }
    pagination_class = StandardPagination
    filter_backends = [DjangoFilterBackend, StrictOrderingFilter]
    filterset_class = SequenceFilter
    ordering_fields = ["number", "start_date"]
    ordering = ["number"]

    def perform_create(self, serializer):
        with transaction.atomic():
            instance = serializer.save(school=self.get_scoped_school())
            record_audit(
                self.request,
                action="create_sequence",
                entity_type="Sequence",
                entity_id=instance.id,
                metadata={"number": instance.number},
                school=instance.school,
            )

    def perform_update(self, serializer):
        if serializer.instance.academic_year.is_archived:
            raise YearArchivedError()
        with transaction.atomic():
            instance = serializer.save()
            record_audit(
                self.request,
                action="update_sequence",
                entity_type="Sequence",
                entity_id=instance.id,
                metadata={"number": instance.number},
                school=instance.school,
            )

    def perform_destroy(self, instance):
        delete_sequence(instance, request=self.request)
