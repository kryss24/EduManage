"""Services métier des écoles."""

from django.db import transaction

from apps.academics.api.services import create_default_levels
from apps.accounts.api.services import create_school_user
from apps.accounts.models import User
from apps.accounts.token_utils import revoke_refresh_tokens
from apps.core.audit import record_audit
from apps.tenants.models import School


@transaction.atomic
def create_school(data: dict, request) -> School:
    """Crée l'école, ses niveaux par défaut et, si fourni, son premier
    administrateur (invité par e-mail). Tout ou rien."""
    data = dict(data)
    admin = data.pop("admin", None)
    school = School.objects.create(**data)
    create_default_levels(school)
    record_audit(
        request,
        action="create_school",
        entity_type="School",
        entity_id=school.id,
        metadata={"name": school.name, "plan": school.plan},
        school=school,
    )
    if admin:
        create_school_user(school, {**admin, "role": User.Role.SCHOOL_ADMIN}, request)
    return school


@transaction.atomic
def update_school(school: School, data: dict, request) -> School:
    """Modifie l'école ; sa désactivation ferme les sessions de ses utilisateurs."""
    school = School.objects.select_for_update(no_key=True).get(pk=school.pk)
    changes = {
        field: {"old": getattr(school, field), "new": value}
        for field, value in data.items()
        if getattr(school, field) != value
    }
    if not changes:
        return school

    for field, change in changes.items():
        setattr(school, field, change["new"])
    school.save()

    if changes.get("is_active", {}).get("new") is False:
        revoke_refresh_tokens(User.objects.filter(school=school))

    record_audit(
        request,
        action="update_school",
        entity_type="School",
        entity_id=school.id,
        metadata={"changes": changes},
        school=school,
    )
    return school
