"""Recherche d'un compte au-delà de l'école de la requête."""

from apps.accounts.models import User
from apps.core.rls import AdminReason, admin_context


@admin_context(AdminReason.EMAIL_LOOKUP)
def user_by_email(email: str) -> User | None:
    """Une adresse est unique sur toute la plateforme. Ne jamais dire à quelle
    école appartient le compte trouvé."""
    return User.objects.filter(email__iexact=email).first()
