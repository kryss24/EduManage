"""Modèles de documents d'une école, et impression des cartes d'élève."""

from __future__ import annotations

from django.db.models import Prefetch
from django.http import Http404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import mixins, status
from rest_framework.decorators import action
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.core.audit import record_audit
from apps.core.files import (
    ImageRenderer,
    JsonErrorsMixin,
    PdfRenderer,
    download_response,
    image_response,
)
from apps.core.openapi import ERROR_BODY
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin
from apps.grades.api.access import get_classroom
from apps.reports.cards import cards_filename, cards_pdf
from apps.reports.models import DocumentTemplate, TemplatePage
from apps.reports.pdf.student_card import SheetOptions
from apps.reports.template_example import example_pdf
from apps.reports.template_services import (
    delete_template,
    import_template,
    use_standard,
    use_template,
)
from apps.reports.templates import templates_of

from .template_serializers import (
    CardsPrintSerializer,
    DocumentTemplateSerializer,
    StandardDocumentSerializer,
    TemplateImportSerializer,
)
from .views import PDF, DocumentViewSet, _file

_CONFLICT = {409: OpenApiResponse(ERROR_BODY, "Refus, voir `code`")}
_SIDE = OpenApiParameter(
    "side", OpenApiTypes.STR, OpenApiParameter.PATH, enum=TemplatePage.Side.values
)


class DocumentTemplateViewSet(
    JsonErrorsMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    GenericViewSet,
):
    """Réservé à la direction : bulletin et carte d'élève de l'école."""

    queryset = DocumentTemplate.objects.none()
    serializer_class = DocumentTemplateSerializer
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "school_settings"
    feature_required_levels = dict.fromkeys(["use", "use_standard"], AccessLevel.ADMIN)
    parser_classes = [JSONParser, MultiPartParser]
    pagination_class = StandardPagination
    filter_backends = []
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.queryset
        # Jamais les octets des fonds : seule la page les sert.
        pages = Prefetch("pages", queryset=TemplatePage.objects.defer("data"))
        return templates_of(self.get_scoped_school()).prefetch_related(pages, "versions")

    def _shown(self, template, status_code=status.HTTP_200_OK):
        fresh = self.get_queryset().get(pk=template.pk)
        return Response(self.get_serializer(fresh).data, status=status_code)

    def _validated(self, serializer_class):
        serializer = serializer_class(data=self.request.data)
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data

    @extend_schema(
        summary="Importer un document de l'école",
        request={"multipart/form-data": TemplateImportSerializer},
        responses={201: DocumentTemplateSerializer} | _CONFLICT,
    )
    def create(self, request):
        data = self._validated(TemplateImportSerializer)
        template = import_template(self.get_scoped_school(), data, request)
        return self._shown(template, status.HTTP_201_CREATED)

    @extend_schema(summary="Enregistrer le nom ou les zones du brouillon")
    def partial_update(self, request, *args, **kwargs):
        # Pas de `partial` : chaque zone recevrait alors ses champs sans valeur par défaut.
        template = self.get_object()
        serializer = self.get_serializer(template, data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return self._shown(template)

    @extend_schema(summary="Supprimer un modèle", responses={204: None})
    def destroy(self, request, pk=None):
        delete_template(self.get_object(), request)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(
        summary="Utiliser ce modèle",
        request=None,
        responses={200: DocumentTemplateSerializer} | _CONFLICT,
    )
    @action(detail=True, methods=["post"])
    def use(self, request, pk=None):
        template = self.get_object()
        use_template(template, request)
        return self._shown(template)

    @extend_schema(
        summary="Revenir au document d'EduManage",
        request=StandardDocumentSerializer,
        responses={204: None},
    )
    @action(detail=False, methods=["post"], url_path="use-standard")
    def use_standard(self, request):
        use_standard(
            self.get_scoped_school(), self._validated(StandardDocumentSerializer)["kind"], request
        )
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(
        summary="Fond d'une face (image JPEG, jeton obligatoire)",
        parameters=[_SIDE],
        responses={(200, "image/jpeg"): OpenApiResponse(OpenApiTypes.BINARY)},
    )
    @action(
        detail=True,
        url_path=r"pages/(?P<side>\w+)",
        renderer_classes=[JSONRenderer, ImageRenderer],
    )
    def page(self, request, pk=None, side=None):
        page = TemplatePage.objects.filter(template=self.get_object(), side=side).first()
        if page is None:
            raise Http404
        return image_response(bytes(page.data), "image/jpeg")

    @extend_schema(summary="Exemple en PDF avec un élève fictif", responses=_file(PDF))
    @action(detail=True, url_path="example", renderer_classes=[JSONRenderer, PdfRenderer])
    def example(self, request, pk=None):
        return download_response(example_pdf(self.get_object()), PDF, "exemple.pdf")


class StudentCardViewSet(DocumentViewSet):
    """Cartes d'élève, réservées à la direction."""

    feature = "students"
    feature_required_levels = {"print": AccessLevel.ADMIN}
    renderer_classes = [JSONRenderer, PdfRenderer]

    @extend_schema(
        summary="Cartes d'une classe en PDF, sur des feuilles A4",
        request=CardsPrintSerializer,
        responses=_file(PDF),
    )
    def print(self, request):
        serializer = CardsPrintSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        classroom = get_classroom(request.user, self.get_scoped_school(), data["classroom"])
        options = SheetOptions(data["per_page"], data["both_sides"], data["crop_marks"])
        document, count = cards_pdf(classroom, data.get("students"), options)
        record_audit(
            request,
            action="print_student_cards",
            entity_type="Classroom",
            entity_id=classroom.id,
            metadata={"cards": count},
            school=classroom.school,
        )
        return download_response(document, PDF, cards_filename(classroom))
