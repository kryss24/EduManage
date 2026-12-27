"""Accords du parent connecté."""

from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsParentAccount
from apps.consents.models import PhotoConsent
from apps.core.tenancy import SchoolIsActive

from .services import read_consents, save_consents


class ChildConsentSerializer(serializers.Serializer):
    student_id = serializers.UUIDField()
    first_name = serializers.CharField()
    photo_consent = serializers.ChoiceField(choices=PhotoConsent.Choice.choices, allow_null=True)


class ConsentsSerializer(serializers.Serializer):
    terms_version = serializers.CharField()
    accepted_version = serializers.CharField(allow_null=True)
    accepted_at = serializers.DateTimeField(allow_null=True)
    children = ChildConsentSerializer(many=True)


class ConsentsWriteSerializer(serializers.Serializer):
    accepted_version = serializers.CharField(max_length=20, required=False)
    photo_consents = serializers.DictField(
        child=serializers.ChoiceField(choices=PhotoConsent.Choice.choices),
        required=False,
        help_text="Réponse par identifiant d'élève. Un enfant absent garde la sienne.",
    )

    def validate_photo_consents(self, value):
        field = serializers.UUIDField()
        return {field.run_validation(student_id): choice for student_id, choice in value.items()}


class ParentConsentsView(APIView):
    permission_classes = [IsAuthenticated, SchoolIsActive, IsParentAccount]

    @extend_schema(summary="Mes accords", responses=ConsentsSerializer)
    def get(self, request):
        return Response(ConsentsSerializer(read_consents(request.user)).data)

    @extend_schema(
        summary="Accepter les conditions, répondre pour la photo",
        request=ConsentsWriteSerializer,
        responses=ConsentsSerializer,
    )
    def patch(self, request):
        serializer = ConsentsWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(
            ConsentsSerializer(save_consents(request.user, serializer.validated_data, request)).data
        )
