"""Routage des rapports financiers, sous /api/reports/."""

from django.urls import path

from .report_views import LedgerExportViewSet, ReportViewSet, UnpaidExportViewSet

urlpatterns = [
    path("recovery/", ReportViewSet.as_view({"get": "recovery"}), name="report-recovery"),
    path("balance/", ReportViewSet.as_view({"get": "balance"}), name="report-balance"),
    path("unpaid/", ReportViewSet.as_view({"get": "unpaid"}), name="report-unpaid"),
    path(
        "unpaid/export.csv",
        UnpaidExportViewSet.as_view({"get": "export"}),
        name="report-unpaid-csv",
    ),
    path(
        "transactions/export.csv",
        LedgerExportViewSet.as_view({"get": "export"}),
        name="report-transactions-csv",
    ),
]
