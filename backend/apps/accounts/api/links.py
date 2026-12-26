"""Liens à usage unique : invitation et réinitialisation du mot de passe.

Aucun jeton n'est stocké. Chaque jeton est un HMAC calculé notamment sur le
hash du mot de passe actuel : choisir un nouveau mot de passe invalide donc
tous les liens déjà envoyés. Les deux usages ont un sel distinct, donc un
jeton ne peut pas passer pour l'autre.
"""

import uuid
from datetime import UTC, datetime

from django.conf import settings
from django.contrib.auth.tokens import PasswordResetTokenGenerator
from django.utils.crypto import constant_time_compare
from django.utils.http import base36_to_int

from apps.accounts.models import User
from apps.accounts.school_access import can_sign_in
from apps.core.background import run_in_background
from apps.core.notifications import Message, Notifier
from apps.core.rls import AdminReason, admin_context


class _LinkTokenGenerator(PasswordResetTokenGenerator):
    """Générateur Django avec un sel et une durée de validité propres."""

    def __init__(self, purpose: str, timeout_setting: str):
        super().__init__()
        self.key_salt = f"apps.accounts.links.{purpose}"
        self._timeout_setting = timeout_setting

    @property
    def timeout(self):
        return getattr(settings, self._timeout_setting)

    def _now(self):
        # Django utilise l'heure locale : un changement d'heure ou de fuseau
        # fausserait la durée de validité.
        return datetime.now(UTC).replace(tzinfo=None)

    def check_token(self, user, token):
        try:
            timestamp = base36_to_int(token.split("-")[0])
        except ValueError:
            return False
        if not constant_time_compare(
            self._make_token_with_timestamp(user, timestamp, self.secret), token
        ):
            return False
        return self._num_seconds(self._now()) - timestamp <= self.timeout


invitation_tokens = _LinkTokenGenerator("invitation", "INVITATION_TIMEOUT")
password_reset_tokens = _LinkTokenGenerator("password-reset", "PASSWORD_RESET_TIMEOUT")


def make_link_token(user: User, generator: _LinkTokenGenerator) -> str:
    return f"{user.pk.hex}-{generator.make_token(user)}"


def get_user_for_token(raw_token: str, generators) -> User | None:
    """Utilisateur désigné par un jeton valide, sinon `None`.

    La ligne est verrouillée : à appeler dans la transaction qui change le mot
    de passe, pour qu'un même lien ne serve pas deux fois en parallèle.
    """
    user_id, _, token = raw_token.partition("-")
    try:
        user = (
            User.objects.select_for_update(of=("self",))
            .select_related("school")
            .get(pk=uuid.UUID(hex=user_id))
        )
    except (ValueError, User.DoesNotExist):
        return None
    if not can_sign_in(user):
        return None
    if not any(generator.check_token(user, token) for generator in generators):
        return None
    return user


def _send_link(user_id, generator, subject, template):
    with admin_context(AdminReason.ACCESS_LINK):
        user = User.objects.select_related("school").get(pk=user_id)
    token = make_link_token(user, generator)
    Notifier().send(
        user,
        Message(
            subject=subject,
            template=template,
            context={
                "user": user,
                "school": user.school,
                # Page déjà présente dans le frontend : elle sert aux deux usages.
                "url": f"{settings.FRONTEND_BASE_URL}/reset-password?token={token}",
                "hours": generator.timeout // 3600,
            },
        ),
    )


def send_invitation(user_id):
    _send_link(
        user_id,
        invitation_tokens,
        "Votre invitation à rejoindre EduManage",
        "accounts/email/invitation",
    )


def send_password_reset(user_id):
    _send_link(
        user_id,
        password_reset_tokens,
        "Réinitialisation de votre mot de passe EduManage",
        "accounts/email/password_reset",
    )


def queue_access_link(user: User) -> None:
    """Envoie, hors requête, une invitation si le compte n'a jamais eu de mot
    de passe, sinon un lien de réinitialisation."""
    send = send_password_reset if user.has_usable_password() else send_invitation
    run_in_background(send, user.pk)
