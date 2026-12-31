"""Carte d'un élève pour la direction ; travail sans réseau pour l'enseignant."""

from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.academics.models import Student
from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.attendance.api.services import roll_call_clock
from apps.badges.cards import card_state, replace_card
from apps.badges.offline import offline_week
from apps.core.openapi import ERROR_BODY
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin
from apps.tenants.school_settings import get_school_settings

from .serializers import CardStateSerializer, OfflineSerializer, ReplaceCardSerializer


class PupilCardViewSet(TenantScopedViewSetMixin, GenericViewSet):
    """Réservé à la direction : qui lit un code peut imprimer la carte."""

    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "students"
    feature_required_levels = {"retrieve": AccessLevel.ADMIN, "replace": AccessLevel.ADMIN}
    queryset = Student.objects.select_related("school")
    serializer_class = CardStateSerializer
    filter_backends = []
    pagination_class = None

    @extend_schema(summary="Carte en service d'un élève, et ses anciennes cartes")
    def retrieve(self, request, pk=None):
        return Response(CardStateSerializer(card_state(self.get_object())).data)

    @extend_schema(
        summary="Remplacer une carte perdue : l'ancienne est refusée",
        request=ReplaceCardSerializer,
        responses={200: CardStateSerializer, 409: OpenApiResponse(ERROR_BODY, "Refus")},
    )
    def replace(self, request, pk=None):
        student = self.get_object()
        serializer = ReplaceCardSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        replace_card(student, serializer.validated_data["remark"], request)
        return Response(CardStateSerializer(card_state(student)).data)


class OfflineViewSet(TenantScopedViewSetMixin, GenericViewSet):
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "attendance"
    feature_required_levels = {"retrieve": AccessLevel.WRITE}
    queryset = Student.objects.none()
    serializer_class = OfflineSerializer
    filter_backends = []
    pagination_class = None

    @extend_schema(summary="Mes cours, mes classes et leurs cartes pour sept jours")
    def retrieve(self, request):
        school = self.get_scoped_school()
        settings = get_school_settings(school)
        week = offline_week(school, request.user)
        context = {
            **self.get_serializer_context(),
            "now": roll_call_clock(school, settings),
            "late_after": settings.check_in_late_after,
        }
        return Response(OfflineSerializer(week, context=context).data)
