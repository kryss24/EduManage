"""Vues des enseignants."""

from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import filters, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ReadOnlyModelViewSet

from apps.academics.models import Teacher
from apps.accounts.features import AccessLevel, access_level_for, level_satisfies
from apps.accounts.permissions import HasFeatureAccess
from apps.accounts.scoping import teachers_visible_to
from apps.core.filters import StrictOrderingFilter
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin

from ..filters import TeacherFilter
from ..serializers import (
    TeacherDetailSerializer,
    TeacherDetailWithSalarySerializer,
    TeacherSerializer,
    TeacherWithSalarySerializer,
    TeacherWriteSerializer,
)
from ..services import create_teacher, delete_teacher, update_teacher
from ..teacher_queries import with_teacher_details


@extend_schema_view(
    list=extend_schema(
        summary="Lister les enseignants", responses=TeacherWithSalarySerializer(many=True)
    ),
    retrieve=extend_schema(
        summary="Fiche d'un enseignant", responses=TeacherDetailWithSalarySerializer
    ),
)
class TeacherViewSet(TenantScopedViewSetMixin, ReadOnlyModelViewSet):
    """Enseignants. `monthly_salary` est absent des réponses faites à un
    utilisateur qui n'a pas la fonctionnalité `teacher_salaries`."""

    queryset = Teacher.objects.none()
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "teachers"
    feature_required_levels = dict.fromkeys(
        ["create", "partial_update", "destroy"], AccessLevel.ADMIN
    )
    pagination_class = StandardPagination
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, StrictOrderingFilter]
    filterset_class = TeacherFilter
    search_fields = ["first_name", "last_name", "email", "phone"]
    ordering_fields = ["last_name", "first_name", "language_section"]
    ordering = ["last_name", "first_name"]

    def get_serializer_class(self):
        granted = access_level_for(self.request.user.role, "teacher_salaries")
        sees_salary = level_satisfies(granted, AccessLevel.READ)
        if self.action == "retrieve":
            return TeacherDetailWithSalarySerializer if sees_salary else TeacherDetailSerializer
        return TeacherWithSalarySerializer if sees_salary else TeacherSerializer

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Teacher.objects.none()
        return teachers_visible_to(self.request.user, school=self.get_scoped_school())

    def filter_queryset(self, queryset):
        if self.action not in ("list", "retrieve"):
            return queryset
        queryset = super().filter_queryset(queryset)
        # `id` départage les homonymes : sans lui, la pagination peut en sauter.
        queryset = queryset.order_by(*queryset.query.order_by, "id")
        return with_teacher_details(queryset, self.request.user, self.get_scoped_school())

    def _written(self, teacher, status_code):
        """Fiche relue après écriture."""
        queryset = Teacher.objects.filter(pk=teacher.pk)
        shown = with_teacher_details(queryset, self.request.user, self.get_scoped_school()).get()
        return Response(self.get_serializer(shown).data, status=status_code)

    def _validated(self, instance=None):
        serializer = TeacherWriteSerializer(
            instance,
            data=self.request.data,
            partial=instance is not None,
            context=self.get_serializer_context(),
        )
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data

    @extend_schema(
        summary="Créer un enseignant, ses classes et son compte",
        request=TeacherWriteSerializer,
        responses={201: TeacherWithSalarySerializer},
    )
    def create(self, request):
        teacher = create_teacher(self.get_scoped_school(), self._validated(), request)
        return self._written(teacher, status.HTTP_201_CREATED)

    @extend_schema(
        summary="Modifier un enseignant, ses classes ou son compte",
        request=TeacherWriteSerializer(partial=True),
        responses=TeacherWithSalarySerializer,
    )
    def partial_update(self, request, pk=None):
        teacher = self.get_object()
        teacher = update_teacher(teacher, self._validated(teacher), request)
        return self._written(teacher, status.HTTP_200_OK)

    @extend_schema(summary="Supprimer un enseignant sans historique", responses={204: None})
    def destroy(self, request, pk=None):
        delete_teacher(self.get_object(), request)
        return Response(status=status.HTTP_204_NO_CONTENT)
