"""Vues des comptes d'une école, des invitations et du mot de passe oublié."""

from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import filters, mixins, status
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.viewsets import GenericViewSet

from apps.accounts.features import AccessLevel
from apps.accounts.models import User
from apps.accounts.permissions import HasFeatureAccess
from apps.core.background import run_in_background
from apps.core.filters import StrictOrderingFilter
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin

from .filters import SchoolUserFilter
from .links import invitation_tokens, password_reset_tokens
from .school_view import accounts_seen_by
from .serializers import (
    DetailSerializer,
    NewPasswordSerializer,
    PasswordResetRequestSerializer,
    SchoolUserCreateSerializer,
    SchoolUserSerializer,
)
from .services import (
    create_school_user,
    process_password_reset_request,
    send_access_link,
    set_password_from_token,
    set_role_active,
    update_school_user,
)
from .throttles import PasswordResetEmailThrottle


@extend_schema_view(
    list=extend_schema(summary="Lister les comptes de l'école"),
    retrieve=extend_schema(summary="Détail d'un compte"),
    create=extend_schema(summary="Créer un compte et envoyer son invitation"),
    partial_update=extend_schema(summary="Modifier un compte"),
)
class SchoolUserViewSet(
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    mixins.UpdateModelMixin,
    GenericViewSet,
):
    """Comptes de l'école de la requête. Aucune suppression : un compte se
    désactive."""

    queryset = User.objects.none()
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "school_settings"
    feature_required_levels = dict.fromkeys(
        [
            "list",
            "retrieve",
            "create",
            "partial_update",
            "activate",
            "deactivate",
            "reset_password",
            "activate_role",
            "deactivate_role",
        ],
        AccessLevel.ADMIN,
    )
    http_method_names = ["get", "post", "patch", "head", "options"]
    pagination_class = StandardPagination
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, StrictOrderingFilter]
    filterset_class = SchoolUserFilter
    search_fields = ["shown_first_name", "shown_last_name", "email"]
    ordering_fields = ["last_name", "first_name", "role", "is_active", "date_joined"]
    ordering = ["last_name", "first_name"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return User.objects.none()
        return accounts_seen_by(self.get_scoped_school())

    def get_serializer_class(self):
        return SchoolUserCreateSerializer if self.action == "create" else SchoolUserSerializer

    def create(self, request, *args, **kwargs):
        school = self.get_scoped_school()
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = create_school_user(school, serializer.validated_data, request)
        shown = self.get_queryset().get(pk=user.pk)
        return Response(
            {**SchoolUserSerializer(shown).data, "invitation_sent": True},
            status=status.HTTP_201_CREATED,
        )

    def _update(self, user, data):
        """Relu après écriture, tel que cette école doit le voir."""
        update_school_user(user, data, self.request, self.get_scoped_school())
        return self.get_queryset().get(pk=user.pk)

    def perform_update(self, serializer):
        serializer.instance = self._update(serializer.instance, serializer.validated_data)

    def _set_active(self, is_active):
        user = self._update(self.get_object(), {"is_active": is_active})
        return Response(self.get_serializer(user).data)

    @extend_schema(summary="Réactiver un compte", request=None, responses=SchoolUserSerializer)
    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        return self._set_active(True)

    @extend_schema(summary="Désactiver un compte", request=None, responses=SchoolUserSerializer)
    @action(detail=True, methods=["post"])
    def deactivate(self, request, pk=None):
        return self._set_active(False)

    def _set_role_active(self, role, is_active):
        user, school = self.get_object(), self.get_scoped_school()
        set_role_active(user, role, is_active, self.request, school)
        return Response(self.get_serializer(self.get_queryset().get(pk=user.pk)).data)

    @extend_schema(summary="Rouvrir un seul rôle", request=None, responses=SchoolUserSerializer)
    @action(detail=True, methods=["post"], url_path="roles/(?P<role>[A-Z_]+)/activate")
    def activate_role(self, request, pk=None, role=None):
        return self._set_role_active(role, True)

    @extend_schema(summary="Couper un seul rôle", request=None, responses=SchoolUserSerializer)
    @action(detail=True, methods=["post"], url_path="roles/(?P<role>[A-Z_]+)/deactivate")
    def deactivate_role(self, request, pk=None, role=None):
        return self._set_role_active(role, False)

    @extend_schema(
        summary="Envoyer un nouveau lien d'accès par e-mail",
        request=None,
        responses=DetailSerializer,
    )
    @action(detail=True, methods=["post"], url_path="reset-password")
    def reset_password(self, request, pk=None):
        send_access_link(self.get_object(), self.get_scoped_school(), request)
        return Response(
            {"detail": "Un lien de réinitialisation a été envoyé à l'adresse e-mail du compte."}
        )


class PasswordResetRequestView(APIView):
    """Mot de passe oublié : même réponse que le compte existe ou non."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "password_reset"

    def get_throttles(self):
        throttles = super().get_throttles()
        # Suit le réglage global : aucune limitation si elle est désactivée (tests).
        return [*throttles, PasswordResetEmailThrottle()] if throttles else []

    @extend_schema(
        summary="Demander un lien de réinitialisation",
        request=PasswordResetRequestSerializer,
        responses=DetailSerializer,
    )
    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        run_in_background(
            process_password_reset_request, serializer.validated_data["email"], request
        )
        return Response(
            {
                "detail": "Si un compte actif correspond à cette adresse e-mail, un lien de "
                "réinitialisation vient d'être envoyé."
            }
        )


class _SetPasswordFromLinkView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "password_reset_confirm"
    token_generators = ()
    success_message = ""

    def post(self, request):
        serializer = NewPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        set_password_from_token(
            serializer.validated_data["token"],
            serializer.validated_data["new_password"],
            self.token_generators,
            request,
        )
        return Response({"detail": self.success_message})


@extend_schema(
    summary="Choisir un nouveau mot de passe depuis un lien",
    request=NewPasswordSerializer,
    responses=DetailSerializer,
)
class PasswordResetConfirmView(_SetPasswordFromLinkView):
    # Accepte aussi une invitation : le frontend n'a qu'une page pour les deux.
    token_generators = (password_reset_tokens, invitation_tokens)
    success_message = (
        "Votre mot de passe a été réinitialisé. Vous pouvez maintenant vous connecter."
    )


@extend_schema(
    summary="Accepter une invitation en choisissant son mot de passe",
    request=NewPasswordSerializer,
    responses=DetailSerializer,
)
class InvitationAcceptView(_SetPasswordFromLinkView):
    token_generators = (invitation_tokens,)
    success_message = "Votre compte est prêt. Vous pouvez maintenant vous connecter."
