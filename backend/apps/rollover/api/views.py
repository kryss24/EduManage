"""Assistant « Nouvelle année scolaire »."""

from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.core.openapi import ERROR_BODY
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin
from apps.rollover.creation import create_year, enroll_later
from apps.rollover.models import VacantPost, YearPlan

from . import services
from .queries import plan_view, pupils_view, vacant_posts, waiting_counts, year_counts
from .serializers import (
    CreatedSerializer,
    EnrolledSerializer,
    PlanRowsSerializer,
    PlanSerializer,
    PupilDecisionSerializer,
    PupilsQuerySerializer,
    PupilsSerializer,
    SaveAnswersSerializer,
    StartSerializer,
    VacantPostsSerializer,
    VacantQuerySerializer,
)

CONFLICT = OpenApiResponse(ERROR_BODY, "Refus, voir `code`")


def _validated(serializer_class, data):
    serializer = serializer_class(data=data)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data


class YearPlanViewSet(TenantScopedViewSetMixin, GenericViewSet):
    """Réservé à la direction. Rien n'est créé avant `create_year`."""

    queryset = YearPlan.objects.select_related("school", "source_year", "year")
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "classrooms"
    feature_required_levels = {
        name: AccessLevel.ADMIN
        for name in (
            "list",
            "start",
            "retrieve",
            "save",
            "abandon",
            "create_year",
            "pupils",
            "decide",
            "undo",
            "enroll",
        )
    }
    pagination_class = None
    filter_backends = []

    def _plan_response(self, plan, **kwargs):
        return Response(PlanSerializer(plan_view(plan)).data, **kwargs)

    @extend_schema(summary="Préparations d'année de l'école", responses=PlanRowsSerializer)
    def list(self, request):
        plans = list(self.get_queryset())
        context = {"waiting": waiting_counts(plans)}
        rows = {"results": plans, "years": year_counts(self.get_scoped_school())}
        return Response(PlanRowsSerializer(rows, context=context).data)

    @extend_schema(
        summary="Commencer la préparation de l'année suivante",
        request=StartSerializer,
        responses={201: PlanSerializer, 409: CONFLICT},
    )
    def start(self, request):
        school = self.get_scoped_school()
        year_id = _validated(StartSerializer, request.data).get("year")
        if year_id:
            plan = services.start_promotion(school, year_id, request)
        else:
            plan = services.start_plan(school, request)
        return self._plan_response(plan, status=status.HTTP_201_CREATED)

    @extend_schema(summary="Relire une préparation", responses=PlanSerializer)
    def retrieve(self, request, pk=None):
        return self._plan_response(self.get_object())

    @extend_schema(
        summary="Enregistrer des réponses",
        request=SaveAnswersSerializer,
        responses={200: PlanSerializer, 409: CONFLICT},
    )
    def save(self, request, pk=None):
        plan = self.get_object()
        data = _validated(SaveAnswersSerializer, request.data)
        return self._plan_response(services.save_answers(plan, data))

    @extend_schema(
        summary="Abandonner une préparation", request=None, responses={204: None, 409: CONFLICT}
    )
    def abandon(self, request, pk=None):
        services.abandon_plan(self.get_object(), request)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(
        summary="Créer l'année préparée",
        request=None,
        responses={201: CreatedSerializer, 409: CONFLICT},
    )
    def create_year(self, request, pk=None):
        plan = create_year(self.get_object(), request)
        data = {
            "year": plan.year.pk,
            "label": plan.year.label,
            "is_active": plan.year.is_active,
            "skipped_lessons": plan.skipped_lessons,
        }
        return Response(CreatedSerializer(data).data, status=status.HTTP_201_CREATED)

    @extend_schema(
        summary="Passage des élèves d'une classe",
        parameters=[PupilsQuerySerializer],
        responses=PupilsSerializer,
    )
    def pupils(self, request, pk=None):
        query = _validated(PupilsQuerySerializer, request.query_params)
        view = pupils_view(self.get_object(), query.get("classroom"))
        return Response(PupilsSerializer(view).data)

    @extend_schema(
        summary="Décider pour un élève",
        request=PupilDecisionSerializer,
        responses={204: None, 409: CONFLICT},
    )
    def decide(self, request, pk=None, student_id=None):
        plan = self.get_object()
        services.decide(
            plan, student_id, _validated(PupilDecisionSerializer, request.data), request
        )
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(
        summary="Revenir à la décision proposée",
        request=None,
        responses={204: None, 409: CONFLICT},
    )
    def undo(self, request, pk=None, student_id=None):
        services.undo_decision(self.get_object(), student_id)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(
        summary="Réinscrire les élèves décidés dans l'année créée",
        request=None,
        responses={200: EnrolledSerializer, 409: CONFLICT},
    )
    def enroll(self, request, pk=None):
        return Response(EnrolledSerializer(enroll_later(self.get_object(), request)).data)


class VacantPostViewSet(TenantScopedViewSetMixin, GenericViewSet):
    queryset = VacantPost.objects.none()
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "classrooms"
    feature_required_levels = {"list": AccessLevel.ADMIN}
    pagination_class = None
    filter_backends = []

    @extend_schema(
        summary="Postes à pourvoir, avec les cours qui attendent",
        parameters=[VacantQuerySerializer],
        responses=VacantPostsSerializer,
    )
    def list(self, request):
        query = _validated(VacantQuerySerializer, request.query_params)
        posts = vacant_posts(self.get_scoped_school(), query.get("academic_year"))
        return Response(VacantPostsSerializer({"results": posts}).data)
