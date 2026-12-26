from django.db import connection
from django.http import JsonResponse
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.readiness import is_ready


def not_found(request, exception=None):
    """Adresse inconnue : du JSON, comme toutes les erreurs de l'API."""
    return JsonResponse({"detail": "Introuvable."}, status=404)


def server_error(request):
    return JsonResponse({"detail": "Une erreur interne est survenue."}, status=500)


def _status(name, value):
    return inline_serializer(name, {"status": serializers.ChoiceField(choices=[value])})


class HealthCheckView(APIView):
    """Endpoint public de supervision : vérifie que l'API répond et que la base est joignable."""

    permission_classes = [AllowAny]
    authentication_classes = []
    # Une sonde régulière ne doit ni être refusée, ni dépendre des compteurs.
    throttle_classes = []

    @extend_schema(summary="L'API répond", responses=_status("Health", "ok"))
    def get(self, request):
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        return Response({"status": "ok"})


class ReadinessView(APIView):
    """Contrôle d'exploitation : base et compteurs joignables, migrations appliquées."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = []

    @extend_schema(
        summary="L'API peut recevoir du trafic",
        responses={
            200: _status("Ready", "ready"),
            503: _status("Unavailable", "unavailable"),
        },
    )
    def get(self, request):
        if is_ready():
            return Response({"status": "ready"})
        return Response({"status": "unavailable"}, status=503)
