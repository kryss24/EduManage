"""Vues réservées à EduManage. Seule la fiche de l'éditeur se lit sans connexion."""

from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.viewsets import GenericViewSet, ViewSet

from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.core.rls import AdminReason, admin_context
from apps.platform.dashboard import platform_dashboard
from apps.platform.licences import delete_licence, save_licence
from apps.platform.models import Licence
from apps.platform.publisher import get_publisher, update_publisher

from .dashboard_serializers import PlatformDashboardSerializer
from .serializers import LicenceSerializer, PublisherSerializer


class PublisherViewSet(ViewSet):
    feature = "tenants"
    feature_required_levels = {"partial_update": AccessLevel.ADMIN}

    def get_permissions(self):
        if self.action == "retrieve":
            return [AllowAny()]
        return [IsAuthenticated(), HasFeatureAccess()]

    def get_authenticators(self):
        # Une session expirée ne doit pas fermer les documents légaux.
        if self.request is not None and self.request.method in ("GET", "HEAD"):
            return []
        return super().get_authenticators()

    @extend_schema(summary="Éditeur du site (public)", auth=[], responses=PublisherSerializer)
    def retrieve(self, request):
        return Response(PublisherSerializer(get_publisher()).data)

    @extend_schema(
        summary="Remplir la fiche de l'éditeur",
        request=PublisherSerializer(partial=True),
        responses=PublisherSerializer,
    )
    def partial_update(self, request):
        serializer = PublisherSerializer(get_publisher(), data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        publisher = update_publisher(serializer.validated_data, request)
        return Response(PublisherSerializer(publisher).data)


@extend_schema_view(
    list=extend_schema(summary="Lister les licences"),
    create=extend_schema(summary="Créer une licence"),
    partial_update=extend_schema(summary="Modifier une licence"),
    destroy=extend_schema(summary="Supprimer une licence", responses={204: None}),
)
class LicenceViewSet(GenericViewSet):
    """Composition des offres. Aucun effet sur les écoles (`docs/plans.md`)."""

    queryset = Licence.objects.prefetch_related("includes")
    serializer_class = LicenceSerializer
    permission_classes = [IsAuthenticated, HasFeatureAccess]
    feature = "tenants"
    feature_required_levels = dict.fromkeys(
        ["list", "create", "partial_update", "destroy"], AccessLevel.ADMIN
    )
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    pagination_class = None
    filter_backends = []

    def list(self, request):
        return Response(self.get_serializer(self.get_queryset(), many=True).data)

    def _save(self, licence, status_code):
        serializer = self.get_serializer(licence, data=self.request.data, partial=bool(licence))
        serializer.is_valid(raise_exception=True)
        saved = save_licence(licence, serializer.validated_data, self.request)
        return Response(self.get_serializer(saved).data, status=status_code)

    def create(self, request):
        return self._save(None, status.HTTP_201_CREATED)

    def partial_update(self, request, pk=None):
        return self._save(self.get_object(), status.HTTP_200_OK)

    def destroy(self, request, pk=None):
        delete_licence(self.get_object(), request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class PlatformDashboardView(APIView):
    """Effectifs et usage de toutes les écoles, pour EduManage seulement."""

    permission_classes = [IsAuthenticated, HasFeatureAccess]
    feature = "tenants"

    @extend_schema(
        summary="Vue globale du super administrateur", responses=PlatformDashboardSerializer
    )
    def get(self, request):
        with admin_context(AdminReason.SCHOOLS):
            return Response(PlatformDashboardSerializer(platform_dashboard()).data)
