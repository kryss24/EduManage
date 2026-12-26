"""Authentification JWT, qui fixe l'école de la requête dans PostgreSQL."""

from drf_spectacular.contrib.rest_framework_simplejwt import SimpleJWTScheme
from rest_framework_simplejwt.authentication import JWTAuthentication

from apps.core.request_log import bind_request_context
from apps.core.rls import AdminReason, activate_admin, activate_school


class TenantJWTAuthentication(JWTAuthentication):
    """L'école vient du compte relu en base, jamais du jeton ni du client.

    Un super administrateur n'en a pas : il ne voit rien tant que
    `get_request_school` n'a pas validé l'école demandée.
    """

    def get_user(self, validated_token):
        school_id = None
        activate_admin(AdminReason.AUTHENTICATION)
        try:
            user = super().get_user(validated_token)
            school_id = user.school_id
        finally:
            activate_school(school_id)
        bind_request_context(user=user.pk, school=school_id)
        return user


class TenantJWTScheme(SimpleJWTScheme):
    target_class = "apps.accounts.authentication.TenantJWTAuthentication"
