"""Vues des classes."""

from django.db import transaction
from django.db.models import Count, Q
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import filters
from rest_framework.permissions import IsAuthenticated
from rest_framework.viewsets import ModelViewSet

from apps.academics.models import Classroom
from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.accounts.scoping import classrooms_visible_to
from apps.core.audit import record_audit
from apps.core.filters import StrictOrderingFilter
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin
from apps.tenants.plans import ensure_quota

from ..filters import ClassroomFilter
from ..serializers import ClassroomSerializer
from ..services import YearArchivedError, delete_classroom


@extend_schema_view(
    list=extend_schema(summary="Lister les classes"),
    retrieve=extend_schema(summary="Détail d'une classe"),
    create=extend_schema(summary="Créer une classe"),
    update=extend_schema(summary="Modifier une classe"),
    partial_update=extend_schema(summary="Modifier partiellement une classe"),
    destroy=extend_schema(summary="Supprimer une classe"),
)
class ClassroomViewSet(TenantScopedViewSetMixin, ModelViewSet):
    """CRUD des classes."""

    queryset = Classroom.objects.none()
    serializer_class = ClassroomSerializer
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "classrooms"
    feature_required_levels = {
        "destroy": AccessLevel.ADMIN,
    }
    pagination_class = StandardPagination
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, StrictOrderingFilter]
    filterset_class = ClassroomFilter
    search_fields = ["name"]
    ordering_fields = ["name", "level__order"]
    ordering = ["name"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Classroom.objects.none()
        user = self.request.user
        school = self.get_scoped_school()
        qs = classrooms_visible_to(user, school=school)
        return (
            qs.select_related("academic_year", "level")
            .annotate(
                students_count=Count(
                    "enrollments", filter=Q(enrollments__student__is_active=True), distinct=True
                ),
                subjects_count=Count("subjects", distinct=True),
            )
            .prefetch_related("classroom_teachers__teacher")
            .distinct()
        )

    def perform_create(self, serializer):
        school = self.get_scoped_school()
        with transaction.atomic():
            ensure_quota(
                school,
                "classrooms",
                academic_year=serializer.validated_data["academic_year"],
            )
            instance = serializer.save(school=school)
            record_audit(
                self.request,
                action="create_classroom",
                entity_type="Classroom",
                entity_id=instance.id,
                metadata={"name": instance.name},
                school=instance.school,
            )

    def perform_update(self, serializer):
        if serializer.instance.academic_year.is_archived:
            raise YearArchivedError()
        with transaction.atomic():
            instance = serializer.save()
            record_audit(
                self.request,
                action="update_classroom",
                entity_type="Classroom",
                entity_id=instance.id,
                metadata={"name": instance.name},
                school=instance.school,
            )

    def perform_destroy(self, instance):
        delete_classroom(instance, request=self.request)
