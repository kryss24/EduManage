"""Vues des écoles."""

from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import filters, mixins, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.viewsets import GenericViewSet, ViewSet

from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.core.filters import StrictOrderingFilter
from apps.core.pagination import StandardPagination
from apps.core.rls import AdminReason, activate_admin
from apps.core.tenancy import SchoolIsActive, get_request_school
from apps.tenants.models import School
from apps.tenants.school_settings import get_school_settings

from .filters import SchoolFilter
from .serializers import OwnSchoolSerializer, SchoolCreateSerializer, SchoolSerializer
from .services import create_school, update_school
from .settings_serializers import SchoolSettingsSerializer
from .settings_services import update_school_settings


@extend_schema_view(
    list=extend_schema(summary="Lister les écoles"),
    retrieve=extend_schema(summary="Détail d'une école"),
    create=extend_schema(summary="Créer une école et inviter son premier administrateur"),
    partial_update=extend_schema(summary="Modifier une école"),
)
class SchoolViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    mixins.UpdateModelMixin,
    GenericViewSet,
):
    """Écoles de la plateforme (`SUPER_ADMIN`). Aucune suppression : une école
    se désactive."""

    queryset = School.objects.all()
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "tenants"
    feature_required_levels = dict.fromkeys(
        ["list", "retrieve", "create", "partial_update", "activate", "deactivate"],
        AccessLevel.ADMIN,
    )
    http_method_names = ["get", "post", "patch", "head", "options"]
    pagination_class = StandardPagination
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, StrictOrderingFilter]
    filterset_class = SchoolFilter
    search_fields = ["name", "city"]
    ordering_fields = ["name", "city", "created_at"]
    ordering = ["name"]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)  # droits vérifiés d'abord
        activate_admin(AdminReason.SCHOOLS)

    def get_serializer_class(self):
        return SchoolCreateSerializer if self.action == "create" else SchoolSerializer

    def perform_create(self, serializer):
        serializer.instance = create_school(serializer.validated_data, self.request)

    def perform_update(self, serializer):
        serializer.instance = update_school(
            serializer.instance, serializer.validated_data, self.request
        )

    def _set_active(self, is_active):
        school = update_school(self.get_object(), {"is_active": is_active}, self.request)
        return Response(self.get_serializer(school).data)

    @extend_schema(summary="Activer une école", request=None, responses=SchoolSerializer)
    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        return self._set_active(True)

    @extend_schema(
        summary="Désactiver une école (coupe l'accès de tous ses utilisateurs)",
        request=None,
        responses=SchoolSerializer,
    )
    @action(detail=True, methods=["post"])
    def deactivate(self, request, pk=None):
        return self._set_active(False)


class OwnSchoolView(APIView):
    """École de l'utilisateur connecté, consultée et modifiée par sa direction."""

    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "school_settings"

    @extend_schema(summary="Consulter sa propre école", responses=OwnSchoolSerializer)
    def get(self, request):
        return Response(OwnSchoolSerializer(get_request_school(request)).data)

    @extend_schema(
        summary="Modifier sa propre école",
        request=OwnSchoolSerializer(partial=True),
        responses=OwnSchoolSerializer,
    )
    def patch(self, request):
        school = get_request_school(request)
        serializer = OwnSchoolSerializer(school, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        school = update_school(school, serializer.validated_data, request)
        return Response(OwnSchoolSerializer(school).data, status=status.HTTP_200_OK)


class SchoolSettingsViewSet(ViewSet):
    """Réglages de l'école : lus par tous ses comptes, modifiés par la direction."""

    feature = "school_settings"
    feature_required_levels = {"partial_update": AccessLevel.ADMIN}

    def get_permissions(self):
        permissions = [IsAuthenticated(), SchoolIsActive()]
        # Seule la lecture est ouverte à tous ; toute autre action suit la matrice.
        if self.action != "retrieve":
            permissions.append(HasFeatureAccess())
        return permissions

    @extend_schema(summary="Consulter les réglages de l'école", responses=SchoolSettingsSerializer)
    def retrieve(self, request):
        settings = get_school_settings(get_request_school(request))
        return Response(SchoolSettingsSerializer(settings).data)

    @extend_schema(
        summary="Modifier les réglages de l'école",
        request=SchoolSettingsSerializer(partial=True),
        responses=SchoolSettingsSerializer,
    )
    def partial_update(self, request):
        school = get_request_school(request)
        serializer = SchoolSettingsSerializer(
            get_school_settings(school), data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        settings = update_school_settings(school, serializer.validated_data, request)
        return Response(SchoolSettingsSerializer(settings).data)
