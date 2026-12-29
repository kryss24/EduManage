"""Téléchargement des reçus, des bulletins et des exports."""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.exceptions import NotFound
from rest_framework.permissions import IsAuthenticated
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.viewsets import ViewSet

from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess, IsTeacher
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.core.files import JsonErrorsMixin, PdfRenderer, ZipRenderer, download_response
from apps.core.openapi import ERROR_BODY
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin
from apps.finance.api.payment_queries import payments_visible_to
from apps.finance.models import Payment, SalaryPayment
from apps.grades.api.access import get_classroom, get_sequence
from apps.reports.documents import receipt_filename, receipt_pdf, report_card_filename
from apps.reports.exports import export_filename
from apps.reports.models import ExportStatus
from apps.reports.salary_documents import salary_receipt_filename, salary_receipt_pdf

from .serializers import ExportJobSerializer, ExportRequestSerializer, ReportCardQuerySerializer
from .services import (
    audit_export,
    get_export,
    get_student,
    report_card_document,
    start_export,
)

PDF, ZIP, JSON = "application/pdf", "application/zip", "application/json"


NOT_AVAILABLE = {409: OpenApiResponse(ERROR_BODY, "Pas encore disponible, voir `code`")}


def _file(media_type):
    return {(200, media_type): OpenApiResponse(OpenApiTypes.BINARY)}


class DocumentViewSet(JsonErrorsMixin, TenantScopedViewSetMixin, ViewSet):
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]


class ReceiptDocumentViewSet(DocumentViewSet):
    """Reçu d'un paiement ; un parent n'a que ceux de ses enfants."""

    feature = "tuition_payments"
    renderer_classes = [JSONRenderer, PdfRenderer]

    @extend_schema(summary="Reçu en PDF", responses=_file(PDF))
    def receipt(self, request, pk=None):
        payments = payments_visible_to(request.user, self.get_scoped_school())
        payment = payments.filter(pk=pk).first()
        if payment is None:
            raise NotFound("Paiement introuvable.")
        document = receipt_pdf(payment)
        record_audit(
            request,
            action="download_receipt",
            entity_type="Payment",
            entity_id=payment.id,
            metadata={"number": payment.receipt.number},
            school=payment.school,
        )
        return download_response(document, PDF, receipt_filename(payment))


class SalaryReceiptViewSet(JsonErrorsMixin, TenantScopedViewSetMixin, ViewSet):
    """Reçu d'un salaire, pour l'enseignant payé et lui seul. Rien pour un salaire annulé."""

    permission_classes = [IsAuthenticated, SchoolIsActive, IsTeacher]
    renderer_classes = [JSONRenderer, PdfRenderer]

    @extend_schema(summary="Mon reçu de salaire en PDF", responses=_file(PDF))
    def receipt(self, request, pk=None):
        salaries = SalaryPayment.objects.for_school(self.get_scoped_school()).select_related(
            "school", "teacher", "paid_by"
        )
        payment = salaries.filter(
            pk=pk, teacher__user=request.user, status=Payment.Status.VALID
        ).first()
        if payment is None:
            raise NotFound("Salaire introuvable.")
        document = salary_receipt_pdf(payment)
        record_audit(
            request,
            action="download_salary_receipt",
            entity_type="SalaryPayment",
            entity_id=payment.id,
            metadata={"reference": payment.reference},
            school=payment.school,
        )
        return download_response(document, PDF, salary_receipt_filename(payment))


class ReportCardDocumentViewSet(DocumentViewSet):
    """Bulletins : direction et enseignants de la classe, jamais les parents."""

    feature = "report_cards"
    renderer_classes = [JSONRenderer, PdfRenderer]
    # L'export ne modifie rien : la lecture des bulletins suffit.
    feature_required_levels = {"export": AccessLevel.READ}

    def _validated(self, serializer_class, data):
        serializer = serializer_class(data=data)
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data

    @extend_schema(
        summary="Bulletin en PDF",
        parameters=[ReportCardQuerySerializer],
        responses=_file(PDF) | NOT_AVAILABLE,
    )
    def report_card(self, request, student_id=None):
        school = self.get_scoped_school()
        query = self._validated(ReportCardQuerySerializer, request.query_params)
        student = get_student(request.user, school, student_id)
        sequence = get_sequence(school, query["sequence"])
        document, official = report_card_document(
            request.user, school, student, sequence, query["preview"]
        )
        name = report_card_filename(student, sequence)
        if not official:
            return download_response(document, PDF, f"apercu-{name}")
        record_audit(
            request,
            action="download_report_card",
            entity_type="Student",
            entity_id=student.id,
            metadata={"sequence": sequence.number},
            school=school,
        )
        return download_response(document, PDF, name)

    @extend_schema(
        summary="Demander l'archive des bulletins d'une classe",
        request=ExportRequestSerializer,
        responses={(202, JSON): ExportJobSerializer},
    )
    def export(self, request, classroom_id=None):
        data = self._validated(ExportRequestSerializer, request.data)
        school = self.get_scoped_school()
        classroom = get_classroom(request.user, school, classroom_id)
        sequence = get_sequence(school, data["sequence"], classroom.academic_year)
        job = start_export(classroom, sequence, request)
        return Response(ExportJobSerializer(job).data, status=status.HTTP_202_ACCEPTED)


class ExportViewSet(DocumentViewSet):
    """Suivi et téléchargement d'un export."""

    feature = "report_cards"
    renderer_classes = [JSONRenderer, ZipRenderer]

    @extend_schema(summary="Avancement d'un export", responses={(200, JSON): ExportJobSerializer})
    def retrieve(self, request, pk=None):
        job = get_export(request.user, self.get_scoped_school(), pk)
        return Response(ExportJobSerializer(job).data)

    @extend_schema(
        summary="Télécharger l'archive d'un export", responses=_file(ZIP) | NOT_AVAILABLE
    )
    def download(self, request, pk=None):
        job = get_export(request.user, self.get_scoped_school(), pk)
        if job.status != ExportStatus.COMPLETED:
            raise BusinessError("Cet export n'est pas terminé.", code="export_not_ready")
        audit_export(request, "download_report_cards", job)
        return download_response(bytes(job.archive), ZIP, export_filename(job))
