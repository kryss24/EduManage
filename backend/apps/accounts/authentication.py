"""Authentification JWT, qui fixe l'école de la requête dans PostgreSQL."""

from drf_spectacular.contrib.rest_framework_simplejwt import SimpleJWTScheme
from rest_framework.exceptions import PermissionDenied
from rest_framework_simplejwt.authentication import JWTAuthentication

from apps.accounts.models import User
from apps.accounts.school_access import linked_schools, open_space
from apps.core.request_log import bind_request_context
from apps.core.rls import AdminReason, activate_admin, activate_schools

SPACE_HEADER = "X-Space"


class TenantJWTAuthentication(JWTAuthentication):
    """Les écoles viennent du compte relu en base, jamais du jeton ni du client.

    Un parent en a parfois plusieurs : ses routes les réunissent toutes, et
    `get_request_school` se limite à une seule pour les routes partagées.
    Tout autre rôle travaille dans une école à la fois : la première, tant que
    `get_request_school` n'a pas ouvert celle de l'en-tête.

    Une personne qui a plusieurs rôles en ouvre un seul par requête, désigné par
    `X-Space` : `user.role` devient ce rôle, et les autres ne sont pas accessibles.
    Une vue qui sert à choisir déclare `ignores_space = True`.

    Un super administrateur n'en a pas : il ne voit rien tant que
    `get_request_school` n'a pas validé l'école demandée.
    """

    _wanted_space: str | None = None

    def authenticate(self, request):
        view = (getattr(request, "parser_context", None) or {}).get("view")
        if not getattr(view, "ignores_space", False):
            self._wanted_space = request.headers.get(SPACE_HEADER)
        return super().authenticate(request)

    def get_user(self, validated_token):
        school_ids = []
        activate_admin(AdminReason.AUTHENTICATION)
        try:
            user = super().get_user(validated_token)
            if not open_space(user, self._wanted_space):
                raise PermissionDenied("Votre compte n'a pas accès à cet espace.")
            school_ids = [school.pk for school in linked_schools(user)]
            if user.role != User.Role.PARENT:
                school_ids = school_ids[:1]
        finally:
            activate_schools(school_ids)
        bind_request_context(user=user.pk, school=next(iter(school_ids), None))
        return user


class TenantJWTScheme(SimpleJWTScheme):
    target_class = "apps.accounts.authentication.TenantJWTAuthentication"
