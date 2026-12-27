"""Postes de direction et de caisse proposés à une personne qui a déjà un compte."""

from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ViewSet

from apps.accounts.models import STAFF_ROLES
from apps.accounts.permissions import IsSchoolAccount

from .shared_accounts import accept_school, refuse_school


class PostAnswerSerializer(serializers.Serializer):
    ok = serializers.BooleanField()


class PostRequestViewSet(ViewSet):
    """Répond quel que soit le rôle ouvert. L'enseignant et le parent ont une fiche dans
    l'école : leurs demandes ont leurs propres routes."""

    permission_classes = [IsAuthenticated, IsSchoolAccount]

    @extend_schema(summary="Accepter un poste", request=None, responses=PostAnswerSerializer)
    def accept(self, request, pk=None):
        accept_school(request.user, STAFF_ROLES, pk, request)
        return Response({"ok": True})

    @extend_schema(summary="Refuser un poste", request=None, responses=PostAnswerSerializer)
    def refuse(self, request, pk=None):
        refuse_school(request.user, STAFF_ROLES, pk, request)
        return Response({"ok": True})
