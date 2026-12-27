"""Vues des notes. Un parent ou un caissier n'y a jamais accès."""

from django.db.models import Count, F, Q, Sum
from django.shortcuts import get_object_or_404
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import filters
from rest_framework.mixins import ListModelMixin
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.accounts.permissions import HasFeatureAccess
from apps.accounts.scoping import classrooms_visible_to, students_visible_to
from apps.core.filters import StrictOrderingFilter
from apps.core.idempotency import HEADER, get_idempotency_key, run_idempotent
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin
from apps.grades.calculations import round_average
from apps.grades.frozen import with_frozen_rules, with_pass_threshold
from apps.grades.models import Grade
from apps.platform.modules import Module

from .filters import GradeFilter
from .results import classroom_summary, student_grades, subject_statuses
from .serializers import (
    ClassroomSummarySerializer,
    GradeRecordSerializer,
    GridQuerySerializer,
    GridSavedSerializer,
    GridSaveSerializer,
    GridSerializer,
    StatusQuerySerializer,
    StudentGradesQuerySerializer,
    StudentGradesSerializer,
    SubjectStatusesSerializer,
    SummaryQuerySerializer,
)
from .services import read_grid, save_grid, school_policy


class GradeViewSet(TenantScopedViewSetMixin, GenericViewSet):
    """Grille de saisie et moyennes : la direction voit tout, l'enseignant
    écrit dans ses matières et lit les moyennes de ses classes."""

    queryset = Grade.objects.none()
    serializer_class = GridSerializer
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "grades"
    pagination_class = None

    def _validated(self, serializer_class, data):
        serializer = serializer_class(data=data, context=self.get_serializer_context())
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data

    def _query(self, serializer_class):
        return self._validated(serializer_class, self.request.query_params)

    @extend_schema(
        summary="Grille de saisie d'une matière",
        parameters=[GridQuerySerializer],
        responses=GridSerializer,
    )
    def grid(self, request):
        query = self._query(GridQuerySerializer)
        school = self.get_scoped_school()
        return Response(GridSerializer(read_grid(request.user, school, **_ids(query))).data)

    @extend_schema(
        summary="Enregistrer une grille, ligne par ligne",
        request=GridSaveSerializer,
        responses=GridSavedSerializer,
        parameters=[
            OpenApiParameter(
                HEADER,
                OpenApiTypes.UUID,
                OpenApiParameter.HEADER,
                description="Une clé par lot ; obligatoire avec `detect_conflicts`.",
            )
        ],
    )
    def save_grid(self, request):
        data = self._validated(GridSaveSerializer, request.data)
        school = self.get_scoped_school()

        def operation():
            saved = save_grid(request.user, school, data, request)
            return 200, GridSavedSerializer(saved).data

        if data["detect_conflicts"]:
            request._request.usage_module = Module.OFFLINE_GRADES
        # Un lot saisi hors connexion peut être renvoyé : il lui faut une clé.
        if data["detect_conflicts"] or HEADER in request.headers:
            return run_idempotent(request, school, get_idempotency_key(request), operation)
        status_code, saved = operation()
        return Response(saved, status=status_code)

    @extend_schema(
        summary="Avancement de la saisie par matière",
        parameters=[StatusQuerySerializer],
        responses=SubjectStatusesSerializer,
    )
    def subject_statuses(self, request):
        query = self._query(StatusQuerySerializer)
        statuses = subject_statuses(request.user, self.get_scoped_school(), **_ids(query))
        return Response(SubjectStatusesSerializer(statuses).data)

    @extend_schema(
        summary="Moyennes des élèves d'une classe",
        parameters=[SummaryQuerySerializer],
        responses=ClassroomSummarySerializer,
    )
    def classroom_summary(self, request, classroom_id=None):
        query = self._query(SummaryQuerySerializer)
        school = self.get_scoped_school()
        summary = classroom_summary(request.user, school, classroom_id, **_ids(query))
        return Response(ClassroomSummarySerializer(summary).data)

    @extend_schema(
        summary="Notes et moyennes d'un élève",
        parameters=[StudentGradesQuerySerializer],
        responses=StudentGradesSerializer,
    )
    def student_grades(self, request, student_id=None):
        school = self.get_scoped_school()
        student = get_object_or_404(students_visible_to(request.user, school), pk=student_id)
        params = self._query(StudentGradesQuerySerializer)
        result = student_grades(request.user, school, student, params)
        return Response(StudentGradesSerializer(result).data)


def _ids(query: dict) -> dict:
    """`{"subject": …}` → `{"subject_id": …}`, les noms attendus par les services."""
    return {f"{name}_id": value for name, value in query.items()}


@extend_schema_view(list=extend_schema(summary="Notes enregistrées, avec leur synthèse"))
class GradeRecordViewSet(TenantScopedViewSetMixin, ListModelMixin, GenericViewSet):
    """Notes enregistrées ; l'enseignant voit celles de ses classes."""

    queryset = Grade.objects.none()
    serializer_class = GradeRecordSerializer
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "grades"
    pagination_class = StandardPagination
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, StrictOrderingFilter]
    filterset_class = GradeFilter
    search_fields = [
        "student__last_name",
        "student__first_name",
        "student__matricule",
        "subject__name",
    ]
    ordering_fields = ["student__last_name", "value", "subject__name"]
    ordering = ["student__last_name"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Grade.objects.none()
        classrooms = classrooms_visible_to(self.request.user, self.get_scoped_school())
        grades = Grade.objects.filter(subject__classroom__in=classrooms).select_related(
            "student", "subject__classroom", "sequence"
        )
        policy = school_policy(self.get_scoped_school())
        return with_pass_threshold(with_frozen_rules(grades), policy.pass_threshold)

    def filter_queryset(self, queryset):
        queryset = super().filter_queryset(queryset)
        order = queryset.query.order_by
        return queryset.order_by(*order, "student__last_name", "student__first_name", "id")

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        response = self.get_paginated_response(GradeRecordSerializer(page, many=True).data)
        threshold = school_policy(self.get_scoped_school()).pass_threshold
        response.data["summary"] = self._summary(queryset, threshold)
        return response

    @staticmethod
    def _summary(queryset, threshold) -> dict:
        """Synthèse de toutes les notes filtrées, pas seulement de la page.

        Chaque note publiée garde le coefficient et la note de passage de son
        bulletin ; `pass_threshold` est la valeur actuelle.
        """
        totals = queryset.order_by().aggregate(
            points=Sum(F("value") * F("coefficient")),
            weight=Sum("coefficient"),
            total=Count("id"),
            passed=Count("id", filter=Q(value__gte=F("pass_threshold"))),
        )
        weight = totals["weight"]
        return {
            "average": float(round_average(totals["points"] / weight)) if weight else None,
            "average_is_provisional": True,
            "pass_threshold": float(threshold),
            "pass_count": totals["passed"],
            "fail_count": totals["total"] - totals["passed"],
        }
