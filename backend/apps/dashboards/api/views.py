"""Vues des tableaux de bord : lecture seule."""

from drf_spectacular.utils import extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.accounts.permissions import IsDirection, IsTeacher
from apps.core.models import AuditLog
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin
from apps.finance.api.payment_serializers import YearQuerySerializer

from .activities import activity_logs, describe
from .admin_queries import admin_dashboard
from .serializers import ActivitySerializer, AdminDashboardSerializer, TeacherDashboardSerializer
from .teacher_queries import teacher_dashboard


class AdminDashboardViewSet(TenantScopedViewSetMixin, GenericViewSet):
    """Réservé à la direction : il réunit notes et finances de toute l'école."""

    queryset = AuditLog.objects.none()
    permission_classes = [IsAuthenticated, SchoolIsActive, IsDirection]
    serializer_class = ActivitySerializer
    pagination_class = StandardPagination
    filter_backends = []

    @extend_schema(
        summary="Tableau de bord de la direction",
        parameters=[YearQuerySerializer],
        responses=AdminDashboardSerializer,
    )
    def dashboard(self, request):
        query = YearQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        school = self.get_scoped_school()
        data = admin_dashboard(school, query.validated_data.get("academic_year"))
        return Response(AdminDashboardSerializer(data).data)

    @extend_schema(summary="Activités récentes de l'école", responses=ActivitySerializer(many=True))
    def activities(self, request):
        school = self.get_scoped_school()
        page = self.paginate_queryset(activity_logs(school))
        return self.get_paginated_response(
            ActivitySerializer(describe(school, page), many=True).data
        )


class TeacherDashboardViewSet(TenantScopedViewSetMixin, GenericViewSet):
    """L'enseignant connecté ; aucun paramètre n'en désigne un autre."""

    queryset = AuditLog.objects.none()
    permission_classes = [IsAuthenticated, SchoolIsActive, IsTeacher]
    serializer_class = TeacherDashboardSerializer

    @extend_schema(
        summary="Tableau de bord de l'enseignant connecté", responses=TeacherDashboardSerializer
    )
    def dashboard(self, request):
        data = teacher_dashboard(request.user, self.get_scoped_school())
        return Response(TeacherDashboardSerializer(data).data)
