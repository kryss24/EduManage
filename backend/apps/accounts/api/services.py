"""Services métier des comptes d'une école et du mot de passe oublié."""

from functools import partial

from axes.utils import reset as reset_axes_attempts
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.accounts.models import SHARED_ROLES, SchoolAccess, User
from apps.accounts.school_access import can_sign_in
from apps.accounts.token_utils import revoke_refresh_tokens
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.core.rls import AdminReason, admin_context
from apps.tenants.models import School
from apps.tenants.plans import ensure_feature

from .links import get_user_for_token, queue_access_link
from .shared_accounts import accesses_of, is_shared, queue_access_request, set_accesses_active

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
    # `is_shared` : même refus, pour ne pas dire que le compte sert aussi ailleurs.
    if user.teacher_profiles.exists() or user.guardian_profiles.exists() or is_shared(user):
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


def _apply(user: User, changes: dict, accesses: list[SchoolAccess]) -> None:
    """Enregistre les changements ; l'accès d'un compte partagé est tenu par école."""
    fields = dict(changes)
    if accesses and "is_active" in fields:
        set_accesses_active(user, accesses, fields.pop("is_active"))
    was_shared_role = user.role in SHARED_ROLES
    for field, value in fields.items():
        setattr(user, field, value)
    user.save(update_fields=list(fields))
    if "role" in fields:
        # Un seul accès au plus : `_check_role_change` a refusé les comptes partagés.
        if user.role not in SHARED_ROLES:
            SchoolAccess.objects.filter(user=user).delete()
        elif was_shared_role:
            SchoolAccess.objects.filter(user=user).update(role=user.role)
        else:
            SchoolAccess.objects.create(user=user, school=user.school, is_active=user.is_active)
    if changes.get("is_active") is False and not accesses:
        revoke_refresh_tokens(User.objects.filter(pk=user.pk))


def _seen_values(user: User, accesses: list[SchoolAccess], data: dict) -> dict:
    """Valeurs actuelles du compte dans cette école, pour les champs demandés."""
    current = {field: getattr(user, field) for field in data}
    if accesses and "role" in data:
        current["role"] = accesses[0].role
    if accesses and "is_active" in data:
        # Deux espaces dans des états différents : la demande change toujours l'un d'eux.
        is_done = all(access.is_active == data["is_active"] for access in accesses)
        current["is_active"] = data["is_active"] if is_done else not data["is_active"]
    return current


def _update_guest(
    user: User, school: School, accesses: list[SchoolAccess], data: dict, request
) -> User:
    """Compte créé par une autre école : celle-ci ne change que son propre accès."""
    _check_can_manage(request.user, user)
    current = _seen_values(user, accesses, data)
    typed = [key for key in data if key not in ("role", "is_active")]
    current |= {key: getattr(accesses[0], key) for key in typed}
    changes = {key: value for key, value in data.items() if current[key] != value}
    if not changes:
        return user
    if "role" in changes:
        _check_role_change(request.user, user, changes["role"])
    if "is_active" in changes:
        set_accesses_active(user, accesses, changes["is_active"])
    contact = {key: value for key, value in changes.items() if key != "is_active"}
    if contact:
        ids = [access.pk for access in accesses]
        SchoolAccess.objects.filter(pk__in=ids).update(**contact)
    history = {key: (current[key], value) for key, value in changes.items()}
    _audit_update(request, user, school, history)
    return user


def _audit_update(request, user: User, school: School, changes: dict) -> None:
    """`changes` : `{champ: (avant, après)}`."""
    # Les valeurs personnelles (nom, téléphone) ne vont pas dans l'audit.
    metadata = {"fields": sorted(changes)}
    for field in ("role", "is_active"):
        if field in changes:
            old, new = changes[field]
            metadata[field] = {"old": old, "new": new}
    record_audit(
        request,
        action="update_user",
        entity_type="User",
        entity_id=user.id,
        metadata=metadata,
        school=school,
    )


@transaction.atomic
def update_school_user(
    user: User, data: dict, request, school: School | None = None, space: str | None = None
) -> User:
    """Modifie un compte en appliquant les garde-fous de rôle et d'état.

    `space` limite l'activation à un seul des accès donnés par l'école.
    """
    if school is not None and school.pk != user.school_id:
        accesses = accesses_of(user, school, space)
        return _update_guest(user, school, accesses, data, request)
    actor = request.user
    # Verrou sur l'école : deux retraits d'administrateur simultanés ne peuvent
    # pas la laisser sans administrateur.
    School.objects.select_for_update(no_key=True).get(pk=user.school_id)
    user = User.objects.select_related("school").get(pk=user.pk)
    _check_can_manage(actor, user)

    accesses = accesses_of(user, user.school, space)
    current = _seen_values(user, accesses, data)
    changes = {field: value for field, value in data.items() if current[field] != value}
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

    _apply(user, changes, accesses)
    history = {field: (current[field], value) for field, value in changes.items()}
    _audit_update(request, user, user.school, history)
    return user


@transaction.atomic
def send_access_link(user: User, school: School, request) -> None:
    """Envoi d'un nouveau lien à la demande d'un administrateur."""
    _check_can_manage(request.user, user)
    accesses = [access for access in accesses_of(user, school) if access.is_active]
    if not accesses and (user.role in SHARED_ROLES or not user.is_active):
        raise BusinessError(
            "Ce compte est désactivé : réactivez-le avant d'envoyer un lien.",
            code="account_inactive",
        )
    record_audit(
        request,
        action="send_access_link",
        entity_type="User",
        entity_id=user.id,
        school=school,
    )
    pending = [access for access in accesses if access.status == SchoolAccess.Status.PENDING]
    for access in pending:
        transaction.on_commit(partial(queue_access_request, access))
    if not pending:
        transaction.on_commit(lambda: queue_access_link(user))


@admin_context(AdminReason.ACCESS_LINK)
def process_password_reset_request(email: str, request) -> None:
    """Traite « mot de passe oublié ». À lancer hors requête : la recherche du
    compte elle-même ne doit pas influencer le temps de réponse."""
    user = User.objects.select_related("school").filter(email__iexact=email, is_active=True).first()
    if user is None or not can_sign_in(user):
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
