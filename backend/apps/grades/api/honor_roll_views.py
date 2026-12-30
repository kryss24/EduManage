"""Tableaux d'honneur : réservés à la direction."""

from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.viewsets import ViewSet

from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.core.openapi import ERROR_BODY
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin

from .access import get_classroom
from .honor_roll_queries import honor_roll_detail
from .honor_roll_serializers import (
    HonorRollPupilSerializer,
    HonorRollQuerySerializer,
    HonorRollRemovalSerializer,
    HonorRollSerializer,
    HonorRollSettingsSerializer,
    HonorRollTargetSerializer,
)
from .honor_roll_services import (
    apply_conditions,
    conditions,
    remove_pupil,
    restore_pupil,
    update_conditions,
)

_ANSWER = {200: HonorRollSerializer, 409: OpenApiResponse(ERROR_BODY, "Refus, voir `code`")}


class HonorRollViewSet(TenantScopedViewSetMixin, ViewSet):
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "grades"
    feature_required_levels = dict.fromkeys(
        ["show", "apply", "remove", "restore"], AccessLevel.ADMIN
    )

    def _read(self, serializer_class, data):
        """Classe demandée et données validées."""
        serializer = serializer_class(data=data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        school = self.get_scoped_school()
        return get_classroom(self.request.user, school, data["classroom"]), data

    def _shown(self, classroom, period):
        return Response(HonorRollSerializer(honor_roll_detail(classroom, period)).data)

    @extend_schema(
        summary="Tableau d'honneur d'une classe",
        parameters=[HonorRollQuerySerializer],
        responses=HonorRollSerializer,
    )
    def show(self, request):
        classroom, data = self._read(HonorRollQuerySerializer, request.query_params)
        return self._shown(classroom, data.get("period"))

    @extend_schema(
        summary="Créer la liste, ou lui appliquer les réglages du moment",
        request=HonorRollTargetSerializer,
        responses=_ANSWER,
    )
    def apply(self, request):
        classroom, data = self._read(HonorRollTargetSerializer, request.data)
        apply_conditions(classroom, data["period"], request)
        return self._shown(classroom, data["period"])

    @extend_schema(
        summary="Retirer un élève, avec un motif",
        request=HonorRollRemovalSerializer,
        responses=_ANSWER,
    )
    def remove(self, request):
        classroom, data = self._read(HonorRollRemovalSerializer, request.data)
        remove_pupil(classroom, data["period"], data["student"], data["reason"], request)
        return self._shown(classroom, data["period"])

    @extend_schema(
        summary="Remettre un élève au tableau",
        request=HonorRollPupilSerializer,
        responses=_ANSWER,
    )
    def restore(self, request):
        classroom, data = self._read(HonorRollPupilSerializer, request.data)
        restore_pupil(classroom, data["period"], data["student"], request)
        return self._shown(classroom, data["period"])


class HonorRollSettingsView(TenantScopedViewSetMixin, APIView):
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "school_settings"

    @extend_schema(
        summary="Conditions des tableaux d'honneur", responses=HonorRollSettingsSerializer
    )
    def get(self, request):
        return Response(HonorRollSettingsSerializer(conditions(self.get_scoped_school())).data)

    @extend_schema(
        summary="Régler les conditions des prochains tableaux d'honneur",
        request=HonorRollSettingsSerializer,
        responses=HonorRollSettingsSerializer,
    )
    def patch(self, request):
        school = self.get_scoped_school()
        serializer = HonorRollSettingsSerializer(
            data=request.data, partial=True, context={"school": school}
        )
        serializer.is_valid(raise_exception=True)
        update_conditions(school, serializer.validated_data, request)
        return self.get(request)
