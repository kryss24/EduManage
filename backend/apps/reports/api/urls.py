"""Routage des documents, sous /api/."""

from django.urls import path

from .views import (
    ExportViewSet,
    ReceiptDocumentViewSet,
    ReportCardDocumentViewSet,
    SalaryReceiptViewSet,
)

urlpatterns = [
    path(
        "payments/<uuid:pk>/receipt.pdf",
        ReceiptDocumentViewSet.as_view({"get": "receipt"}),
        name="receipt-pdf",
    ),
    path(
        "teachers/me/salaries/<uuid:pk>/receipt.pdf",
        SalaryReceiptViewSet.as_view({"get": "receipt"}),
        name="own-salary-receipt",
    ),
    path(
        "students/<uuid:student_id>/report-card.pdf",
        ReportCardDocumentViewSet.as_view({"get": "report_card"}),
        name="report-card-pdf",
    ),
    path(
        "classrooms/<uuid:classroom_id>/report-cards/export/",
        ReportCardDocumentViewSet.as_view({"post": "export"}),
        name="report-cards-export",
    ),
    path(
        "documents/exports/<uuid:pk>/",
        ExportViewSet.as_view({"get": "retrieve"}),
        name="export-detail",
    ),
    path(
        "documents/exports/<uuid:pk>/download/",
        ExportViewSet.as_view({"get": "download"}),
        name="export-download",
    ),
]
