"""Logo, cachet et signature d'une école."""

from django.http import Http404
from drf_spectacular.helpers import forced_singular_serializer
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import serializers, status
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.viewsets import ViewSet

from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.core.files import ImageRenderer, JsonErrorsMixin, image_response
from apps.core.tenancy import SchoolIsActive, get_request_school
from apps.tenants.identity import Kind, delete_image, save_image
from apps.tenants.models import SchoolImage
from apps.tenants.plans import limits_for

_KIND = OpenApiParameter("kind", OpenApiTypes.STR, OpenApiParameter.PATH, enum=Kind.values)


class SchoolImagesSerializer(serializers.Serializer):
    """Chemins protégés par le jeton, `null` sans image ; `v` change avec elle."""

    logo_url = serializers.CharField(allow_null=True)
    stamp_url = serializers.CharField(allow_null=True)
    signature_url = serializers.CharField(allow_null=True)
    logo_allowed = serializers.BooleanField(help_text="L'offre de l'école inclut le logo.")


class SchoolImageUploadSerializer(serializers.Serializer):
    image = serializers.ImageField()


def _images(school) -> dict:
    prints = dict(SchoolImage.objects.for_school(school).values_list("kind", "sha256"))
    data = {
        f"{kind}_url": f"/api/school-settings/images/{kind}/?v={prints[kind][:12]}"
        if kind in prints
        else None
        for kind in Kind.values
    }
    return SchoolImagesSerializer({**data, "logo_allowed": limits_for(school).logo}).data


class SchoolImageViewSet(JsonErrorsMixin, ViewSet):
    """La direction gère les images. Seul le logo est lisible par les autres
    comptes de l'école : une signature ou un cachet permettrait un faux."""

    feature = "school_settings"
    feature_required_levels = dict.fromkeys(
        ["list", "retrieve", "create", "destroy"], AccessLevel.ADMIN
    )
    parser_classes = [MultiPartParser]

    def get_permissions(self):
        permissions = [IsAuthenticated(), SchoolIsActive()]
        if self.action != "retrieve" or self.kwargs.get("kind") != Kind.LOGO:
            permissions.append(HasFeatureAccess())
        return permissions

    def get_renderers(self):
        renderers = [JSONRenderer()]
        return [*renderers, ImageRenderer()] if self.action == "retrieve" else renderers

    def _kind(self, kind):
        if kind not in Kind.values:
            raise Http404
        return kind

    @extend_schema(
        summary="Images de l'école",
        responses=forced_singular_serializer(SchoolImagesSerializer),
    )
    def list(self, request):
        return Response(_images(get_request_school(request)))

    @extend_schema(
        summary="Logo, cachet ou signature (image JPEG, jeton obligatoire)",
        parameters=[_KIND],
        responses={(200, "image/jpeg"): OpenApiResponse(OpenApiTypes.BINARY)},
    )
    def retrieve(self, request, kind=None):
        images = SchoolImage.objects.for_school(get_request_school(request))
        image = images.filter(kind=self._kind(kind)).first()
        if image is None:
            raise Http404
        return image_response(bytes(image.data), image.content_type)

    @extend_schema(
        summary="Envoyer une image (PNG ou JPEG, 2 Mo au plus)",
        parameters=[_KIND],
        request={"multipart/form-data": SchoolImageUploadSerializer},
        responses=SchoolImagesSerializer,
    )
    def create(self, request, kind=None):
        school = get_request_school(request)
        save_image(school, self._kind(kind), request.FILES.get("image"), request)
        return Response(_images(school))

    @extend_schema(summary="Supprimer une image", parameters=[_KIND], responses={204: None})
    def destroy(self, request, kind=None):
        delete_image(get_request_school(request), self._kind(kind), request)
        return Response(status=status.HTTP_204_NO_CONTENT)
