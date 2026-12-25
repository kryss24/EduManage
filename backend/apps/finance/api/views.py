"""Vues des pensions."""

from django.shortcuts import get_object_or_404
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import filters, serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ReadOnlyModelViewSet

from apps.academics.models import AcademicYear
from apps.accounts.features import AccessLevel
from apps.accounts.models import User
from apps.accounts.permissions import HasFeatureAccess
from apps.core.filters import StrictOrderingFilter
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin
from apps.finance.models import FeeConfig

from .filters import FeeConfigFilter
from .queries import fee_classrooms_visible_to, fee_configs, with_fee_details
from .serializers import (
    FeeConfigCreateSerializer,
    FeeConfigSerializer,
    FeeConfigWriteSerializer,
    FeeCopyResultSerializer,
    FeeCopySerializer,
    FeeOverviewSerializer,
    FeeYearSerializer,
    StaffFeeConfigSerializer,
)
from .services import copy_fee_config, create_fee_config, delete_fee_config, set_fee_config


@extend_schema_view(
    list=extend_schema(
        summary="Lister les pensions", responses=StaffFeeConfigSerializer(many=True)
    ),
    retrieve=extend_schema(summary="Détail d'une pension", responses=StaffFeeConfigSerializer),
)
class FeeConfigViewSet(TenantScopedViewSetMixin, ReadOnlyModelViewSet):
    """Pensions : la direction les définit, le caissier les lit, le parent lit
    celles des classes de ses enfants."""

    queryset = FeeConfig.objects.none()
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "tuition_payments"
    # Le caissier a le niveau « écriture » pour encaisser, pas pour fixer les prix.
    feature_required_levels = dict.fromkeys(
        ["create", "destroy", "upsert", "copy"], AccessLevel.ADMIN
    )
    pagination_class = StandardPagination
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, StrictOrderingFilter]
    filterset_class = FeeConfigFilter
    search_fields = ["classroom__name", "academic_year__label"]
    ordering_fields = ["classroom_name", "total_amount"]
    ordering = ["classroom_name"]

    @property
    def is_parent(self):
        return self.request.user.role == User.Role.PARENT

    def get_serializer_class(self):
        return FeeConfigSerializer if self.is_parent else StaffFeeConfigSerializer

    def get_classrooms(self):
        return fee_classrooms_visible_to(self.request.user, self.get_scoped_school())

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return FeeConfig.objects.none()
        return fee_configs(self.get_classrooms())

    def filter_queryset(self, queryset):
        if self.action != "list":
            return queryset
        queryset = super().filter_queryset(queryset)
        return queryset.order_by(*queryset.query.order_by, "id")

    def _validated(self, serializer_class):
        serializer = serializer_class(data=self.request.data, context=self.get_serializer_context())
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data

    def _written(self, config, status_code=status.HTTP_200_OK):
        """Pension relue après écriture."""
        return Response(
            self.get_serializer(self.get_queryset().get(pk=config.pk)).data, status=status_code
        )

    @extend_schema(
        summary="Créer la pension d'une classe",
        request=FeeConfigCreateSerializer,
        responses={201: StaffFeeConfigSerializer},
    )
    def create(self, request):
        data = self._validated(FeeConfigCreateSerializer)
        config = create_fee_config(data["classroom"], data, request)
        return self._written(config, status.HTTP_201_CREATED)

    @extend_schema(
        summary="Créer ou remplacer la pension d'une classe et ses tranches",
        request=FeeConfigWriteSerializer,
        responses=StaffFeeConfigSerializer,
    )
    def upsert(self, request, classroom_id=None):
        classroom = get_object_or_404(self.get_classrooms(), pk=classroom_id)
        data = self._validated(FeeConfigWriteSerializer)
        return self._written(set_fee_config(classroom, data, request))

    @extend_schema(summary="Supprimer une pension sans paiement", responses={204: None})
    def destroy(self, request, pk=None):
        delete_fee_config(self.get_object(), request)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(
        summary="Copier une pension vers d'autres classes (tout ou rien)",
        request=FeeCopySerializer,
        responses=FeeCopyResultSerializer,
    )
    def copy(self, request):
        data = self._validated(FeeCopySerializer)
        copies = copy_fee_config(self.get_scoped_school(), data, request)
        shown = self.get_queryset().filter(pk__in=[config.pk for config in copies])
        configs = self.get_serializer(shown.order_by("classroom_name", "id"), many=True).data
        return Response({"copied_count": len(copies), "configs": configs})

    @extend_schema(
        summary="Classes d'une année et leur pension",
        parameters=[OpenApiParameter("academic_year", OpenApiTypes.UUID)],
        responses=FeeOverviewSerializer,
    )
    def overview(self, request):
        years = self._visible_years()
        year = self._selected_year(years)
        classrooms = self.get_classrooms().filter(academic_year=year) if year else []
        rows = with_fee_details(classrooms).order_by("level__order", "name") if year else []
        return Response(
            {
                "academic_year": year and year.id,
                "available_years": FeeYearSerializer(years, many=True).data,
                "classrooms": [self._overview_row(classroom) for classroom in rows],
            }
        )

    def _visible_years(self):
        years = AcademicYear.objects.for_school(self.get_scoped_school()).order_by("-start_date")
        if self.is_parent:
            years = years.filter(id__in=self.get_classrooms().values("academic_year_id"))
        return list(years)

    def _selected_year(self, years):
        requested = self.request.query_params.get("academic_year")
        if not requested:
            return next((year for year in years if year.is_active), years[0] if years else None)
        year_id = serializers.UUIDField().run_validation(requested)
        return get_object_or_404(AcademicYear, pk=year_id, id__in=[year.id for year in years])

    def _overview_row(self, classroom):
        config = getattr(classroom, "fee_config", None)
        row = {
            "classroom": classroom.id,
            "classroom_name": classroom.name,
            "level_name": classroom.level.name,
            "level_order": classroom.level.order,
            "is_configured": config is not None,
            "config": None,
        }
        if not self.is_parent:
            row["students_count"] = classroom.students_count
        if config is not None:
            config.classroom = classroom
            config.students_count = classroom.students_count
            row["config"] = self.get_serializer(config).data
        return row
