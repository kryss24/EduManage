"""Vues de la validation des notes et des bulletins publiés."""

from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.helpers import forced_singular_serializer
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import filters
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet, ReadOnlyModelViewSet

from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.accounts.scoping import classrooms_visible_to
from apps.core.filters import StrictOrderingFilter
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin
from apps.grades.models import ClassroomSequence, ReportCard

from .access import get_classroom, get_sequence
from .filters import ReportCardFilter
from .workflow_queries import workflow_detail, workflow_list
from .workflow_serializers import (
    ClassSequenceSerializer,
    PublishSerializer,
    ReportCardDetailSerializer,
    ReportCardSerializer,
    ReturnSerializer,
    WorkflowDetailSerializer,
    WorkflowListQuerySerializer,
    WorkflowListSerializer,
)
from .workflow_services import Action, run_transition


class GradeWorkflowViewSet(TenantScopedViewSetMixin, GenericViewSet):
    """L'enseignant soumet ses classes ; la direction valide, renvoie et publie."""

    queryset = ClassroomSequence.objects.none()
    serializer_class = WorkflowDetailSerializer
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "grades"
    feature_required_levels = {
        "validate_grades": AccessLevel.ADMIN,
        "return_grades": AccessLevel.ADMIN,
        "publish": AccessLevel.ADMIN,
    }
    pagination_class = None

    def _validated(self, serializer_class, data):
        serializer = serializer_class(data=data, context=self.get_serializer_context())
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data

    def _target(self, data):
        school = self.get_scoped_school()
        classroom = get_classroom(self.request.user, school, data["classroom"])
        return classroom, get_sequence(school, data["sequence"], classroom.academic_year)

    def _detail(self, classroom, sequence):
        detail = workflow_detail(self.request.user, self.get_scoped_school(), classroom, sequence)
        return Response(WorkflowDetailSerializer(detail).data)

    def _run(self, action, serializer_class=ClassSequenceSerializer):
        data = self._validated(serializer_class, self.request.data)
        classroom, sequence = self._target(data)
        run_transition(classroom, sequence, action, self.request, data.get("comment", ""))
        return self._detail(classroom, sequence)

    @extend_schema(
        summary="État des notes des classes",
        parameters=[WorkflowListQuerySerializer],
        responses=forced_singular_serializer(WorkflowListSerializer),
    )
    def list(self, request):
        query = self._validated(WorkflowListQuerySerializer, request.query_params)
        items = workflow_list(request.user, self.get_scoped_school(), query)
        return Response(WorkflowListSerializer({"results": items}).data)

    @extend_schema(
        summary="Revue d'une classe : matières, classement et historique",
        parameters=[ClassSequenceSerializer],
        responses=WorkflowDetailSerializer,
    )
    def review(self, request):
        query = self._validated(ClassSequenceSerializer, request.query_params)
        return self._detail(*self._target(query))

    @extend_schema(
        summary="Soumettre les notes à la direction",
        request=ClassSequenceSerializer,
        responses=WorkflowDetailSerializer,
    )
    def submit(self, request):
        return self._run(Action.SUBMITTED)

    @extend_schema(
        summary="Valider les notes soumises",
        request=ClassSequenceSerializer,
        responses=WorkflowDetailSerializer,
    )
    def validate_grades(self, request):
        return self._run(Action.VALIDATED)

    @extend_schema(
        summary="Renvoyer les notes à l'enseignant, avec un motif",
        request=ReturnSerializer,
        responses=WorkflowDetailSerializer,
    )
    def return_grades(self, request):
        return self._run(Action.RETURNED, ReturnSerializer)

    @extend_schema(
        summary="Publier définitivement et créer les bulletins",
        request=PublishSerializer,
        responses=WorkflowDetailSerializer,
    )
    def publish(self, request):
        return self._run(Action.PUBLISHED, PublishSerializer)


@extend_schema_view(
    list=extend_schema(summary="Bulletins publiés"),
    retrieve=extend_schema(
        summary="Bulletin publié, matière par matière", responses=ReportCardDetailSerializer
    ),
)
class ReportCardViewSet(TenantScopedViewSetMixin, ReadOnlyModelViewSet):
    """Bulletins figés ; l'enseignant voit ceux de ses classes."""

    queryset = ReportCard.objects.none()
    serializer_class = ReportCardSerializer
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "report_cards"
    pagination_class = StandardPagination
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, StrictOrderingFilter]
    filterset_class = ReportCardFilter
    search_fields = ["student__last_name", "student__first_name", "student__matricule"]
    ordering_fields = ["rank", "average", "student__last_name", "sequence__number"]
    ordering = ["sequence__number", "classroom__name", "rank"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return ReportCard.objects.none()
        classrooms = classrooms_visible_to(self.request.user, self.get_scoped_school())
        cards = ReportCard.objects.filter(classroom__in=classrooms).select_related(
            "student", "classroom", "sequence__academic_year"
        )
        return cards.prefetch_related("lines") if self.action == "retrieve" else cards

    def filter_queryset(self, queryset):
        if self.action != "list":
            return queryset
        queryset = super().filter_queryset(queryset)
        return queryset.order_by(*queryset.query.order_by, "student__last_name", "id")

    def get_serializer_class(self):
        return ReportCardDetailSerializer if self.action == "retrieve" else ReportCardSerializer
