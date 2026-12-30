"""Impression des tableaux d'honneur."""

from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import serializers
from rest_framework.renderers import JSONRenderer

from apps.accounts.features import AccessLevel
from apps.core.audit import record_audit
from apps.core.files import PdfRenderer, download_response
from apps.core.openapi import ERROR_BODY
from apps.grades.api.access import get_classroom
from apps.grades.models import HonorPeriod
from apps.reports.honor_rolls import honor_rolls_filename, honor_rolls_pdf

from .views import PDF, DocumentViewSet, _file


class HonorRollPrintSerializer(serializers.Serializer):
    classroom = serializers.UUIDField()
    period = serializers.ChoiceField(choices=HonorPeriod.choices)
    students = serializers.ListField(
        child=serializers.UUIDField(),
        required=False,
        max_length=200,
        help_text="Vide : toute la liste.",
    )


class HonorRollDocumentViewSet(DocumentViewSet):
    """Réservé à la direction : le document est remis par l'école, jamais téléchargé."""

    feature = "grades"
    feature_required_levels = {"print": AccessLevel.ADMIN}
    renderer_classes = [JSONRenderer, PdfRenderer]

    @extend_schema(
        summary="Tableaux d'honneur en PDF, une page par élève",
        request=HonorRollPrintSerializer,
        responses=_file(PDF)
        | {409: OpenApiResponse(ERROR_BODY, "Liste vide ou pas encore prête, voir `code`")},
    )
    def print(self, request):
        serializer = HonorRollPrintSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        classroom = get_classroom(request.user, self.get_scoped_school(), data["classroom"])
        document, count = honor_rolls_pdf(classroom, data["period"], data.get("students"))
        record_audit(
            request,
            action="print_honor_rolls",
            entity_type="Classroom",
            entity_id=classroom.id,
            metadata={"period": data["period"], "documents": count},
            school=classroom.school,
        )
        return download_response(document, PDF, honor_rolls_filename(classroom, data["period"]))
