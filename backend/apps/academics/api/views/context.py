"""Vue du contexte scolaire."""

from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import HasFeatureAccess
from apps.core.tenancy import SchoolIsActive, get_request_school

from ..serializers import AcademicContextSerializer
from ..services import get_academic_context


class AcademicContextView(APIView):
    """Retourne l'état synthétique du calendrier et de la structure pour l'école."""

    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "classrooms"

    @extend_schema(
        summary="Contexte scolaire actif de l'école",
        responses={200: AcademicContextSerializer},
    )
    def get(self, request):
        school = get_request_school(request)
        context_data = get_academic_context(school)
        serializer = AcademicContextSerializer(context_data)
        return Response(serializer.data, status=status.HTTP_200_OK)
