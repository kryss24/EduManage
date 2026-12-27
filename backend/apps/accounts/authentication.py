"""Authentification JWT, qui fixe l'école de la requête dans PostgreSQL."""

from drf_spectacular.contrib.rest_framework_simplejwt import SimpleJWTScheme
from rest_framework_simplejwt.authentication import JWTAuthentication

from apps.accounts.models import User
from apps.accounts.school_access import linked_schools
from apps.core.request_log import bind_request_context
from apps.core.rls import AdminReason, activate_admin, activate_schools


class TenantJWTAuthentication(JWTAuthentication):
    """Les écoles viennent du compte relu en base, jamais du jeton ni du client.

    Un parent en a parfois plusieurs : ses routes les réunissent toutes, et
    `get_request_school` se limite à une seule pour les routes partagées.
    Un enseignant travaille dans une école à la fois : la première, tant que
    `get_request_school` n'a pas ouvert celle de l'en-tête.

    Un super administrateur n'en a pas : il ne voit rien tant que
    `get_request_school` n'a pas validé l'école demandée.
    """

    def get_user(self, validated_token):
        school_ids = []
        activate_admin(AdminReason.AUTHENTICATION)
        try:
            user = super().get_user(validated_token)
            school_ids = [school.pk for school in linked_schools(user)]
            if user.role == User.Role.TEACHER:
                school_ids = school_ids[:1]
        finally:
            activate_schools(school_ids)
        bind_request_context(user=user.pk, school=next(iter(school_ids), None))
        return user


class TenantJWTScheme(SimpleJWTScheme):
    target_class = "apps.accounts.authentication.TenantJWTAuthentication"
