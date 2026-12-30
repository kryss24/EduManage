"""Routage des documents, sous /api/."""

from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .honor_roll_views import HonorRollDocumentViewSet
from .template_views import DocumentTemplateViewSet, StudentCardViewSet
from .views import (
    ExportViewSet,
    ReceiptDocumentViewSet,
    ReportCardDocumentViewSet,
    SalaryReceiptViewSet,
)

router = SimpleRouter()
router.register("document-templates", DocumentTemplateViewSet, basename="document-template")

urlpatterns = [
    path("", include(router.urls)),
    path(
        "student-cards/print/",
        StudentCardViewSet.as_view({"post": "print"}),
        name="student-cards-print",
    ),
    path(
        "honor-rolls/print/",
        HonorRollDocumentViewSet.as_view({"post": "print"}),
        name="honor-roll-print",
    ),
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
