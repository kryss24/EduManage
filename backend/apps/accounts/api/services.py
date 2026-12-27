"""Services métier des comptes d'une école et du mot de passe oublié."""

from functools import partial

from axes.utils import reset as reset_axes_attempts
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework.exceptions import NotFound, ValidationError

from apps.accounts.lookups import user_by_email
from apps.accounts.models import STAFF_ROLES, SchoolAccess, User
from apps.accounts.school_access import can_sign_in
from apps.accounts.token_utils import revoke_refresh_tokens
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.core.rls import AdminReason, admin_context
from apps.tenants.models import School
from apps.tenants.plans import ensure_feature

from .links import get_user_for_token, queue_access_link
from .role_rules import (
    check_can_manage,
    check_can_manage_role,
    check_not_last_admin,
    check_role_change,
)
from .shared_accounts import (
    accesses_of,
    queue_access_request,
    request_access,
    set_accesses_active,
)

Role = User.Role
CONTACT_FIELDS = ("first_name", "last_name", "phone")


@transaction.atomic
def create_school_user(school: School, data: dict, request) -> User:
    """Crée un compte sans mot de passe utilisable et envoie son invitation.

    La direction et la caisse n'ont pas de fiche : une adresse déjà connue reçoit une
    proposition de poste, sans que l'école l'apprenne.
    """
    check_can_manage_role(request.user, data["role"])
    if data["role"] == Role.PARENT:
        ensure_feature(school, "parent_space")
    existing = user_by_email(data["email"])
    if existing is not None:
        _propose_post(existing, school, data, request)
        return existing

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


def _propose_post(user: User, school: School, data: dict, request) -> None:
    role = data["role"]
    already_here = SchoolAccess.objects.filter(user=user, school=school, role=role).exists()
    if role not in STAFF_ROLES or user.role == Role.SUPER_ADMIN or already_here:
        raise ValidationError({"email": ["Cette adresse e-mail est déjà utilisée."]})
    typed = {field: data.get(field, "") for field in CONTACT_FIELDS}
    request_access(user, school, role, typed, request)


def _seen_values(holder: User | SchoolAccess, accesses: list[SchoolAccess], data: dict) -> dict:
    """Valeurs actuelles du compte dans cette école, pour les champs demandés."""
    current = {field: getattr(holder, field) for field in data if field in CONTACT_FIELDS}
    roles = [access.role for access in accesses]
    if "role" in data:
        # Un rôle que la personne a déjà ici n'est pas un changement.
        current["role"] = data["role"] if data["role"] in roles else roles[0]
    if "is_active" in data:
        # Deux rôles dans des états différents : la demande change toujours l'un d'eux.
        is_done = all(access.is_active == data["is_active"] for access in accesses)
        current["is_active"] = data["is_active"] if is_done else not data["is_active"]
    return current


def _apply(user: User, school: School, accesses: list[SchoolAccess], changes: dict) -> None:
    """Un compte créé par une autre école : celle-ci ne change que son propre accès."""
    fields = dict(changes)
    if "is_active" in fields:
        set_accesses_active(user, accesses, fields.pop("is_active"))
    if not fields:
        return
    given = SchoolAccess.objects.filter(pk__in=[access.pk for access in accesses])
    if school.pk != user.school_id:
        given.update(**fields)
        return
    for field, value in fields.items():
        setattr(user, field, value)
    user.save(update_fields=list(fields))
    if "role" in fields:
        # Un seul accès : `check_role_change` a refusé les comptes qui en ont plusieurs.
        given.update(role=user.role)


def _audit_update(request, user: User, school: School, changes: dict, role: str | None) -> None:
    """`changes` : `{champ: (avant, après)}`."""
    # Les valeurs personnelles (nom, téléphone) ne vont pas dans l'audit.
    metadata = {"fields": sorted(changes)}
    for field in ("role", "is_active"):
        if field in changes:
            old, new = changes[field]
            metadata[field] = {"old": old, "new": new}
    if role is not None:
        metadata["given_role"] = str(role)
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
    user: User, data: dict, request, school: School, role: str | None = None
) -> User:
    """Modifie un compte en appliquant les garde-fous de rôle et d'état.

    `role` limite l'activation à un seul des rôles donnés par l'école.
    """
    actor = request.user
    # Verrou sur l'école : deux retraits d'administrateur simultanés ne peuvent
    # pas la laisser sans administrateur.
    school = School.objects.select_for_update(no_key=True).get(pk=school.pk)
    user = User.objects.get(pk=user.pk)
    accesses = accesses_of(user, school, role)
    if not accesses:
        raise NotFound("Rôle introuvable.")
    check_can_manage(actor, user, accesses)

    current = _seen_values(user if school.pk == user.school_id else accesses[0], accesses, data)
    changes = {field: value for field, value in data.items() if current[field] != value}
    if not changes:
        return user
    if "role" in changes:
        check_role_change(actor, user, school, changes["role"])
    deactivated = changes.get("is_active") is False
    if deactivated and role is None and actor.pk == user.pk:
        raise BusinessError(
            "Vous ne pouvez pas désactiver votre propre compte.", code="cannot_deactivate_self"
        )
    if "role" in changes or deactivated:
        check_not_last_admin(school, accesses)

    _apply(user, school, accesses, changes)
    history = {field: (current[field], value) for field, value in changes.items()}
    _audit_update(request, user, school, history, role)
    return user


def set_role_active(user: User, role: str, is_active: bool, request, school: School) -> User:
    """Coupe ou rouvre un seul rôle donné par cette école, même le sien."""
    if not SchoolAccess.objects.filter(user=user, school=school, role=role).exists():
        raise NotFound("Rôle introuvable.")
    check_can_manage_role(request.user, role)
    return update_school_user(user, {"is_active": is_active}, request, school, role)


@transaction.atomic
def send_access_link(user: User, school: School, request) -> None:
    """Envoi d'un nouveau lien à la demande d'un administrateur."""
    accesses = accesses_of(user, school)
    check_can_manage(request.user, user, accesses)
    accesses = [access for access in accesses if access.is_active]
    if not accesses:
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
