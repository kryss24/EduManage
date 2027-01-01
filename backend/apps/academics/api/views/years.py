"""Vues des années scolaires."""

from django.db import transaction
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import filters, status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet

from apps.academics.models import AcademicYear
from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.core.audit import record_audit
from apps.core.filters import StrictOrderingFilter
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin

from ..filters import AcademicYearFilter
from ..serializers import (
    AcademicYearSerializer,
    DebtsSerializer,
    SequencePeriodSerializer,
    SequenceSerializer,
)
from ..services import (
    YearArchivedError,
    activate_academic_year,
    archive_academic_year,
    delete_academic_year,
    generate_sequences_for_year,
    set_debts_waived,
)


@extend_schema_view(
    list=extend_schema(summary="Lister les années scolaires"),
    retrieve=extend_schema(summary="Détail d'une année scolaire"),
    create=extend_schema(summary="Créer une année scolaire"),
    update=extend_schema(summary="Modifier une année scolaire"),
    partial_update=extend_schema(summary="Modifier partiellement une année scolaire"),
    destroy=extend_schema(summary="Supprimer une année scolaire"),
)
class AcademicYearViewSet(TenantScopedViewSetMixin, ModelViewSet):
    """CRUD des années scolaires et actions d'activation/archivage/génération."""

    queryset = AcademicYear.objects.all()
    serializer_class = AcademicYearSerializer
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "classrooms"
    feature_required_levels = {
        "destroy": AccessLevel.ADMIN,
        "activate": AccessLevel.ADMIN,
        "archive": AccessLevel.ADMIN,
        "generate_sequences": AccessLevel.ADMIN,
        "debts": AccessLevel.ADMIN,
    }
    pagination_class = StandardPagination
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, StrictOrderingFilter]
    filterset_class = AcademicYearFilter
    search_fields = ["label"]
    ordering_fields = ["start_date", "label"]
    ordering = ["-start_date"]

    def perform_create(self, serializer):
        with transaction.atomic():
            instance = serializer.save(school=self.get_scoped_school())
            record_audit(
                self.request,
                action="create_academic_year",
                entity_type="AcademicYear",
                entity_id=instance.id,
                metadata={"label": instance.label},
                school=instance.school,
            )

    def perform_update(self, serializer):
        if serializer.instance.is_archived:
            raise YearArchivedError()
        with transaction.atomic():
            instance = serializer.save()
            record_audit(
                self.request,
                action="update_academic_year",
                entity_type="AcademicYear",
                entity_id=instance.id,
                metadata={"label": instance.label},
                school=instance.school,
            )

    def perform_destroy(self, instance):
        delete_academic_year(instance, request=self.request)

    @extend_schema(
        summary="Activer une année scolaire",
        request=None,
        responses={200: AcademicYearSerializer},
    )
    @action(detail=True, methods=["post"], url_path="activate")
    def activate(self, request, pk=None):
        instance = self.get_object()
        activated = activate_academic_year(instance, request=request)
        serializer = self.get_serializer(activated)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Archiver une année scolaire",
        request=None,
        responses={200: AcademicYearSerializer},
    )
    @action(detail=True, methods=["post"], url_path="archive")
    def archive(self, request, pk=None):
        instance = self.get_object()
        archived = archive_academic_year(instance, request=request)
        serializer = self.get_serializer(archived)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Ne plus réclamer les impayés d'une année passée, ou y revenir",
        request=DebtsSerializer,
        responses={200: AcademicYearSerializer},
    )
    @action(detail=True, methods=["put"], url_path="debts")
    def debts(self, request, pk=None):
        year = self.get_object()
        serializer = DebtsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        year = set_debts_waived(year, serializer.validated_data["waived"], request=request)
        return Response(self.get_serializer(year).data)

    @extend_schema(
        summary="Générer les 6 séquences d'une année scolaire",
        request=SequencePeriodSerializer(many=True),
        responses={201: SequenceSerializer(many=True)},
    )
    @action(detail=True, methods=["post"], url_path="generate-sequences")
    def generate_sequences(self, request, pk=None):
        instance = self.get_object()
        data = request.data
        if isinstance(data, dict) and "sequences" in data:
            periods = data["sequences"]
        elif isinstance(data, list):
            periods = data
        else:
            raise ValidationError(
                {"detail": "Le corps de la requête doit être une liste de 6 plages de dates."}
            )

        sequences = generate_sequences_for_year(instance, periods, request=request)
        serializer = SequenceSerializer(sequences, many=True, context=self.get_serializer_context())
        return Response(serializer.data, status=status.HTTP_201_CREATED)
