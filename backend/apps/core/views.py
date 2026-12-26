from django.db import connection
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.readiness import is_ready


class HealthCheckView(APIView):
    """Endpoint public de supervision : vérifie que l'API répond et que la base est joignable."""

    permission_classes = [AllowAny]
    authentication_classes = []
    # Une sonde régulière ne doit ni être refusée, ni dépendre des compteurs.
    throttle_classes = []

    @extend_schema(exclude=True)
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

    @extend_schema(exclude=True)
    def get(self, request):
        if is_ready():
            return Response({"status": "ready"})
        return Response({"status": "unavailable"}, status=503)
