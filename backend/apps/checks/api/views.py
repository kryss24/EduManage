"""Constats des contrôles automatiques, réservés à la direction."""

from django.db import transaction
from django.db.models import F
from django.utils import timezone
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.checks.models import Finding
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.core.openapi import ERROR_BODY
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin
from apps.tenants.plans import ensure_feature

from .serializers import (
    SUBJECT_FILTERS,
    CloseSerializer,
    FindingDetailSerializer,
    FindingQuerySerializer,
    FindingSerializer,
)

CONFLICT = OpenApiResponse(ERROR_BODY, "Refus, voir `code`")


class FindingViewSet(TenantScopedViewSetMixin, GenericViewSet):
    queryset = Finding.objects.select_related(
        "school", "student", "teacher", "classroom", "closed_by"
    )
    serializer_class = FindingSerializer
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "attendance"
    feature_required_levels = dict.fromkeys(
        ("list", "retrieve", "close", "reopen"), AccessLevel.ADMIN
    )
    pagination_class = StandardPagination
    filter_backends = []

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Finding.objects.none()
        ensure_feature(self.get_scoped_school(), "automatic_checks")
        return super().get_queryset()

    @extend_schema(
        summary="Constats à traiter, ou déjà traités",
        parameters=[FindingQuerySerializer],
        responses=FindingSerializer(many=True),
    )
    def list(self, request):
        """`open_count` : tous les constats à traiter, quel que soit le filtre."""
        query = FindingQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        closed, subject = query.validated_data["closed"], query.validated_data.get("subject")
        every = self.get_queryset()
        rows = every.filter(closed_at__isnull=not closed)
        if subject:
            rows = rows.filter(SUBJECT_FILTERS[subject])
        latest = ["-closed_at"] if closed else []
        page = self.paginate_queryset(
            rows.order_by(*latest, "-day", F("time").desc(nulls_last=True), "pk")
        )
        response = self.get_paginated_response(FindingSerializer(page, many=True).data)
        response.data["open_count"] = every.filter(closed_at__isnull=True).count()
        return response

    @extend_schema(summary="Un constat et ses détails", responses=FindingDetailSerializer)
    def retrieve(self, request, pk=None):
        return self._detail(self.get_object())

    def _detail(self, finding: Finding):
        return Response(FindingDetailSerializer(finding).data)

    def _locked(self) -> Finding:
        # Droits et école vérifiés d'abord ; la ligne est relue sous verrou.
        found = self.get_object()
        return Finding.objects.select_for_update(of=("self",)).get(pk=found.pk)

    def _save(self, finding: Finding, action: str):
        finding.save()
        # Sans le commentaire : il peut parler de la santé d'un élève.
        record_audit(
            self.request,
            action=action,
            entity_type="Finding",
            entity_id=finding.pk,
            metadata={"kind": finding.kind},
            school=finding.school,
        )
        return self._detail(finding)

    @extend_schema(
        summary="Marquer comme traité",
        request=CloseSerializer,
        responses={200: FindingDetailSerializer, 409: CONFLICT},
    )
    @transaction.atomic
    def close(self, request, pk=None):
        data = CloseSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        finding = self._locked()
        if finding.closed_at:
            raise BusinessError("Ce constat est déjà traité.", code="already_closed")
        finding.closed_at, finding.closed_by = timezone.now(), request.user
        finding.comment = data.validated_data["comment"]
        return self._save(finding, "close_finding")

    @extend_schema(
        summary="Remettre à traiter",
        request=None,
        responses={200: FindingDetailSerializer, 409: CONFLICT},
    )
    @transaction.atomic
    def reopen(self, request, pk=None):
        finding = self._locked()
        if finding.closed_by is None:
            raise BusinessError("Ce constat n'a pas été traité à la main.", code="not_closed")
        finding.closed_at, finding.closed_by, finding.comment = None, None, ""
        return self._save(finding, "reopen_finding")
