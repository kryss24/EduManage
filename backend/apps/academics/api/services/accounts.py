"""Comptes utilisateurs reliés à une fiche d'enseignant ou de tuteur."""

from __future__ import annotations

from rest_framework.exceptions import ValidationError

from apps.academics.models import Guardian, Teacher
from apps.accounts.api.services import create_school_user
from apps.accounts.api.shared_accounts import request_access
from apps.accounts.lookups import user_by_email
from apps.accounts.models import SHARED_ROLES, User


def account_for(profile: Guardian | Teacher, role: str, request) -> User:
    """Compte à relier : celui qui porte déjà cette adresse, ou un nouveau.

    Un compte existant n'est repris que s'il est à un parent ou un enseignant, sans
    fiche de ce rôle dans l'école ; sinon l'adresse est refusée, sans dire à qui elle
    appartient. S'il n'a pas encore ce rôle dans cette école, son titulaire devra
    accepter : l'appelant reçoit la même réponse que pour une adresse nouvelle.
    """
    typed = {key: getattr(profile, key) for key in ("first_name", "last_name", "phone")}
    existing = user_by_email(profile.email)
    if existing is None:
        account = {"email": profile.email, "role": role, **typed}
        return create_school_user(profile.school, account, request)
    records = existing.teacher_profiles if role == User.Role.TEACHER else existing.guardian_profiles
    if existing.role not in SHARED_ROLES or records.filter(school=profile.school_id).exists():
        raise ValidationError({"email": ["Cette adresse e-mail est déjà utilisée."]})
    request_access(existing, profile.school, role, typed, request)
    return existing
