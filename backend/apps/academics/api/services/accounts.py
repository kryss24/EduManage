"""Comptes utilisateurs reliés à une fiche d'enseignant ou de tuteur."""

from __future__ import annotations

from rest_framework.exceptions import ValidationError

from apps.academics.models import Guardian, Teacher
from apps.accounts.api.services import create_school_user
from apps.accounts.lookups import user_by_email
from apps.accounts.models import User


def account_for(profile: Guardian | Teacher, role: str, request) -> User:
    """Compte à relier : celui qui porte déjà cette adresse, ou un nouveau.

    Un compte existant n'est repris que s'il est libre, du même rôle et de la
    même école ; sinon l'adresse est refusée, sans dire à qui elle appartient.
    """
    existing = user_by_email(profile.email)
    if existing is None:
        fields = {key: getattr(profile, key) for key in ("first_name", "last_name", "phone")}
        account = {"email": profile.email, "role": role, **fields}
        return create_school_user(profile.school, account, request)
    is_free = (
        existing.role == role
        and existing.school_id == profile.school_id
        and not hasattr(existing, "guardian_profile")
        and not hasattr(existing, "teacher_profile")
    )
    if not is_free:
        raise ValidationError({"email": ["Cette adresse e-mail est déjà utilisée."]})
    return existing
