"""Vues des matières."""

from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import filters, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ReadOnlyModelViewSet

from apps.academics.models import Subject
from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.accounts.scoping import classrooms_visible_to
from apps.core.filters import StrictOrderingFilter
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin

from ..filters import SubjectFilter
from ..serializers import (
    BulkSubjectsCreatedSerializer,
    BulkSubjectsSerializer,
    SubjectSerializer,
    SubjectWriteSerializer,
)
from ..services import create_subject, create_subjects, delete_subject, update_subject


@extend_schema_view(
    list=extend_schema(summary="Lister les matières"),
    retrieve=extend_schema(summary="Détail d'une matière"),
)
class SubjectViewSet(TenantScopedViewSetMixin, ReadOnlyModelViewSet):
    """Matières : la direction gère tout, l'enseignant lit celles de ses classes."""

    queryset = Subject.objects.none()
    serializer_class = SubjectSerializer
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "classrooms"
    feature_required_levels = dict.fromkeys(
        ["create", "bulk", "partial_update", "destroy"], AccessLevel.ADMIN
    )
    pagination_class = StandardPagination
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, StrictOrderingFilter]
    filterset_class = SubjectFilter
    search_fields = ["name"]
    ordering_fields = ["name", "coefficient"]
    ordering = ["name"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Subject.objects.none()
        classrooms = classrooms_visible_to(self.request.user, school=self.get_scoped_school())
        return Subject.objects.filter(classroom__in=classrooms).select_related(
            "classroom", "teacher"
        )

    def filter_queryset(self, queryset):
        if self.action != "list":
            return queryset
        queryset = super().filter_queryset(queryset)
        # Le même nom revient dans chaque classe : `id` rend la pagination stable.
        return queryset.order_by(*queryset.query.order_by, "classroom__name", "id")

    def _validated(self, serializer_class, instance=None):
        serializer = serializer_class(
            instance,
            data=self.request.data,
            partial=instance is not None,
            context=self.get_serializer_context(),
        )
        serializer.is_valid(raise_exception=True)
        return dict(serializer.validated_data)

    @extend_schema(
        summary="Ajouter une matière",
        request=SubjectWriteSerializer,
        responses={201: SubjectSerializer},
    )
    def create(self, request):
        data = self._validated(SubjectWriteSerializer)
        subject = create_subject(data.pop("classroom"), data, request)
        return Response(self.get_serializer(subject).data, status=status.HTTP_201_CREATED)

    @extend_schema(
        summary="Ajouter plusieurs matières (tout ou rien)",
        request=BulkSubjectsSerializer,
        responses={201: BulkSubjectsCreatedSerializer},
    )
    @action(detail=False, methods=["post"])
    def bulk(self, request):
        data = self._validated(BulkSubjectsSerializer)
        created = create_subjects(data["classroom"], data["items"], request)
        body = {"created": self.get_serializer(created, many=True).data, "count": len(created)}
        return Response(body, status=status.HTTP_201_CREATED)

    @extend_schema(
        summary="Modifier une matière",
        request=SubjectWriteSerializer(partial=True),
        responses=SubjectSerializer,
    )
    def partial_update(self, request, pk=None):
        subject = self.get_object()
        data = self._validated(SubjectWriteSerializer, subject)
        data.pop("classroom", None)
        return Response(self.get_serializer(update_subject(subject, data, request)).data)

    @extend_schema(summary="Supprimer une matière sans notes", responses={204: None})
    def destroy(self, request, pk=None):
        delete_subject(self.get_object(), request)
        return Response(status=status.HTTP_204_NO_CONTENT)
