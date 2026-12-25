"""Vues des rapports financiers."""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.academics.api.services.context import school_today
from apps.accounts.permissions import HasFeatureAccess
from apps.core.audit import record_audit
from apps.core.csv_export import CsvRenderer, csv_response
from apps.core.files import JsonErrorsMixin, safe_name
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin
from apps.finance.models import Payment

from .ledger import LedgerMixin, iter_entries
from .payment_queries import check_classroom, school_years, select_year, year_classrooms
from .payment_serializers import YearQuerySerializer
from .report_csv import LEDGER_HEADER, UNPAID_HEADER, ledger_lines, unpaid_lines
from .report_queries import (
    attach_phones,
    balance_report,
    installment_labels,
    iter_unpaid,
    recovery_report,
    unpaid_rows,
)
from .report_serializers import (
    BalanceSerializer,
    PeriodSerializer,
    RecoverySerializer,
    UnpaidQuerySerializer,
    UnpaidRowSerializer,
)

CSV_FILE = {(200, "text/csv"): OpenApiResponse(OpenApiTypes.STR)}
# Tris permis ; à égalité, l'ordre alphabétique est conservé.
UNPAID_ORDERINGS = {
    "total_remaining": lambda row: row.account.total_remaining,
    "overdue_amount": lambda row: row.account.overdue_amount,
    "days_overdue": lambda row: row.days_overdue,
    "student_name": lambda row: (
        row.account.student.last_name.casefold(),
        row.account.student.first_name.casefold(),
    ),
    "classroom_name": lambda row: row.account.classroom.name.casefold(),
}


class FinancialReportMixin(TenantScopedViewSetMixin):
    """Lecture réservée à la direction et au caissier."""

    queryset = Payment.objects.none()
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "financial_reports"

    def _query(self, serializer_class, **context):
        serializer = serializer_class(data=self.request.query_params, context=context)
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data

    def _audit_export(self, action, metadata):
        school = self.get_scoped_school()
        record_audit(self.request, action, "School", school.id, metadata=metadata, school=school)


class ReportViewSet(FinancialReportMixin, GenericViewSet):
    serializer_class = UnpaidRowSerializer
    pagination_class = StandardPagination

    @extend_schema(
        summary="Recouvrement par classe",
        parameters=[YearQuerySerializer],
        responses=RecoverySerializer,
    )
    def recovery(self, request):
        year_id = self._query(YearQuerySerializer).get("academic_year")
        report = recovery_report(self.get_scoped_school(), year_id)
        return Response(RecoverySerializer(report).data)

    @extend_schema(
        summary="Encaissements, salaires et solde d'une période",
        parameters=[PeriodSerializer],
        responses=BalanceSerializer,
    )
    def balance(self, request):
        school = self.get_scoped_school()
        period = self._query(PeriodSerializer, today=school_today(school))
        return Response(BalanceSerializer(balance_report(school, **period)).data)

    def _sorted(self, rows):
        ordering = self.request.query_params.get("ordering") or "-total_remaining"
        key = UNPAID_ORDERINGS.get(ordering.removeprefix("-"))
        if key is None:
            raise ValidationError({"ordering": f"Le champ de tri '{ordering}' n'est pas autorisé."})
        return sorted(rows, key=key, reverse=ordering.startswith("-"))

    @extend_schema(
        summary="Élèves qui doivent encore de l'argent",
        parameters=[
            UnpaidQuerySerializer,
            OpenApiParameter(
                "ordering",
                enum=[f"{sign}{name}" for name in UNPAID_ORDERINGS for sign in ("", "-")],
            ),
        ],
        responses=UnpaidRowSerializer(many=True),
    )
    def unpaid(self, request):
        school = self.get_scoped_school()
        year, filters = self._unpaid_scope(school)
        rows = self._sorted(unpaid_rows(school, year, filters))
        page = attach_phones(self.paginate_queryset(rows))
        response = self.get_paginated_response(UnpaidRowSerializer(page, many=True).data)
        response.data.update(
            academic_year=year and year.id,
            available_installment_labels=installment_labels(year),
            summary={
                "students_count": len(rows),
                "total_remaining": sum(row.account.total_remaining for row in rows),
                "total_overdue": sum(row.account.overdue_amount for row in rows),
            },
        )
        return response

    def _unpaid_scope(self, school):
        filters = self._query(UnpaidQuerySerializer)
        year = select_year(school_years(school), filters.get("academic_year"))
        if filters.get("classroom"):
            check_classroom(year_classrooms(year), filters["classroom"])
        return year, filters


class CsvExportMixin(JsonErrorsMixin):
    renderer_classes = [JSONRenderer, CsvRenderer]


class UnpaidExportViewSet(CsvExportMixin, ReportViewSet):
    @extend_schema(summary="Impayés en CSV", parameters=[UnpaidQuerySerializer], responses=CSV_FILE)
    def export(self, request):
        school = self.get_scoped_school()
        year, filters = self._unpaid_scope(school)
        label = year.label if year else ""
        self._audit_export("export_unpaid", {"academic_year": label})
        rows = unpaid_lines(iter_unpaid(school, year, filters))
        return csv_response(UNPAID_HEADER, rows, f"impayes-{safe_name(label)}.csv")


class LedgerExportViewSet(CsvExportMixin, LedgerMixin, FinancialReportMixin, GenericViewSet):
    """Mêmes filtres et même tri que `/api/payments/`."""

    @extend_schema(summary="Historique des entrées et sorties en CSV", responses=CSV_FILE)
    def export(self, request):
        school = self.get_scoped_school()
        ledger = self.get_ledger()
        self._audit_export("export_transactions", {"filters": sorted(request.query_params)})
        rows = ledger_lines(school, iter_entries(school, ledger))
        return csv_response(LEDGER_HEADER, rows, f"historique-{school_today(school)}.csv")
