"""Services métier des comptes d'une école et du mot de passe oublié."""

from axes.utils import reset as reset_axes_attempts
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.accounts.models import User
from apps.accounts.token_utils import revoke_refresh_tokens
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.core.rls import AdminReason, admin_context
from apps.tenants.models import School
from apps.tenants.plans import ensure_feature

from .links import get_user_for_token, queue_access_link

Role = User.Role

# Rôles qu'un acteur peut attribuer et gérer. SUPER_ADMIN n'y figure jamais.
MANAGEABLE_ROLES = {
    Role.SCHOOL_ADMIN: {Role.TEACHER, Role.PARENT, Role.CASHIER},
    Role.SUPER_ADMIN: {Role.SCHOOL_ADMIN, Role.TEACHER, Role.PARENT, Role.CASHIER},
}


def _check_can_manage_role(actor: User, role: str) -> None:
    if role not in MANAGEABLE_ROLES.get(actor.role, set()):
        raise BusinessError(
            "Vous ne pouvez pas gérer un compte ayant ce rôle.",
            code="role_not_allowed",
            status_code=403,
        )


def _check_can_manage(actor: User, target: User) -> None:
    if actor.pk != target.pk:
        _check_can_manage_role(actor, target.role)


@transaction.atomic
def create_school_user(school: School, data: dict, request) -> User:
    """Crée un compte sans mot de passe utilisable et envoie son invitation."""
    _check_can_manage_role(request.user, data["role"])
    if data["role"] == Role.PARENT:
        ensure_feature(school, "parent_space")

    # `password=None` : `set_password(None)` pose un mot de passe inutilisable.
    user = User.objects.create_user(password=None, school=school, **data)
    record_audit(
        request,
        action="create_user",
        entity_type="User",
        entity_id=user.id,
        metadata={"role": user.role},
        school=school,
    )
    transaction.on_commit(lambda: queue_access_link(user))
    return user


def _check_role_change(actor: User, user: User, new_role: str) -> None:
    if actor.pk == user.pk:
        raise BusinessError(
            "Vous ne pouvez pas modifier votre propre rôle.", code="cannot_change_own_role"
        )
    _check_can_manage_role(actor, new_role)
    if hasattr(user, "teacher_profile") or hasattr(user, "guardian_profile"):
        raise BusinessError(
            "Ce compte est lié à une fiche enseignant ou parent : son rôle ne peut pas changer.",
            code="role_linked_to_profile",
        )
    if new_role == Role.PARENT:
        ensure_feature(user.school, "parent_space")


def _check_not_last_admin(user: User) -> None:
    others = User.objects.filter(
        school_id=user.school_id, role=Role.SCHOOL_ADMIN, is_active=True
    ).exclude(pk=user.pk)
    if not others.exists():
        raise BusinessError(
            "Cette école doit garder au moins un administrateur actif.",
            code="last_school_admin",
        )


@transaction.atomic
def update_school_user(user: User, data: dict, request) -> User:
    """Modifie un compte en appliquant les garde-fous de rôle et d'état."""
    actor = request.user
    # Verrou sur l'école : deux retraits d'administrateur simultanés ne peuvent
    # pas la laisser sans administrateur.
    School.objects.select_for_update(no_key=True).get(pk=user.school_id)
    user = User.objects.select_related("school").get(pk=user.pk)
    _check_can_manage(actor, user)

    changes = {field: value for field, value in data.items() if getattr(user, field) != value}
    if not changes:
        return user

    if "role" in changes:
        _check_role_change(actor, user, changes["role"])
    deactivated = changes.get("is_active") is False
    if deactivated and actor.pk == user.pk:
        raise BusinessError(
            "Vous ne pouvez pas désactiver votre propre compte.", code="cannot_deactivate_self"
        )
    if user.role == Role.SCHOOL_ADMIN and user.is_active and ("role" in changes or deactivated):
        _check_not_last_admin(user)

    # Les valeurs personnelles (nom, téléphone) ne vont pas dans l'audit.
    metadata = {"fields": sorted(changes)}
    for field in ("role", "is_active"):
        if field in changes:
            metadata[field] = {"old": getattr(user, field), "new": changes[field]}

    for field, value in changes.items():
        setattr(user, field, value)
    user.save(update_fields=list(changes))
    if deactivated:
        revoke_refresh_tokens(User.objects.filter(pk=user.pk))

    record_audit(
        request,
        action="update_user",
        entity_type="User",
        entity_id=user.id,
        metadata=metadata,
        school=user.school,
    )
    return user


@transaction.atomic
def send_access_link(user: User, request) -> None:
    """Envoi d'un nouveau lien à la demande d'un administrateur."""
    _check_can_manage(request.user, user)
    if not user.is_active:
        raise BusinessError(
            "Ce compte est désactivé : réactivez-le avant d'envoyer un lien.",
            code="account_inactive",
        )
    record_audit(
        request,
        action="send_access_link",
        entity_type="User",
        entity_id=user.id,
        school=user.school,
    )
    transaction.on_commit(lambda: queue_access_link(user))


@admin_context(AdminReason.ACCESS_LINK)
def process_password_reset_request(email: str, request) -> None:
    """Traite « mot de passe oublié ». À lancer hors requête : la recherche du
    compte elle-même ne doit pas influencer le temps de réponse."""
    user = User.objects.select_related("school").filter(email__iexact=email, is_active=True).first()
    if user is None or (user.school_id and not user.school.is_active):
        return
    record_audit(
        request,
        action="password_reset_requested",
        entity_type="User",
        entity_id=user.id,
        user=user,
    )
    queue_access_link(user)


@transaction.atomic
@admin_context(AdminReason.ACCESS_LINK)
def set_password_from_token(token: str, new_password: str, generators, request) -> User:
    """Pose le mot de passe choisi depuis un lien et ferme toutes les sessions."""
    user = get_user_for_token(token, generators)
    if user is None:
        raise BusinessError(
            "Ce lien de réinitialisation est invalide ou a expiré.",
            code="invalid_or_expired_token",
            status_code=400,
        )
    try:
        validate_password(new_password, user=user)
    except DjangoValidationError as exc:
        raise ValidationError({"new_password": exc.messages}) from exc

    first_password = not user.has_usable_password()
    user.set_password(new_password)
    user.save(update_fields=["password"])
    revoke_refresh_tokens(User.objects.filter(pk=user.pk))
    # Sans cela, un compte verrouillé après cinq échecs le resterait 15 minutes
    # malgré son nouveau mot de passe.
    reset_axes_attempts(username=user.email)
    record_audit(
        request,
        action="invitation_accepted" if first_password else "password_reset_completed",
        entity_type="User",
        entity_id=user.id,
        user=user,
    )
    return user
