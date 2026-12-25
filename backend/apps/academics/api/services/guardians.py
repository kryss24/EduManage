"""Tuteurs : réutilisation par téléphone, liens avec les élèves, comptes."""

from __future__ import annotations

from django.db import transaction
from django.db.models import Value
from django.db.models.functions import Replace
from rest_framework.exceptions import NotFound, ValidationError

from apps.academics.models import Guardian, Student, StudentGuardian
from apps.accounts.api.services import create_school_user
from apps.accounts.models import User
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.tenants.models import School
from apps.tenants.plans import limits_for

from .enrollments import lock_school
from .errors import AcademicConflictError

NO_PARENT_SPACE = (
    "Le compte de {name} n'a pas été créé : l'offre de l'école n'inclut pas l'espace parent."
)


def find_by_phone(school: School, phone: str) -> Guardian | None:
    """Tuteur de l'école ayant ce numéro, espaces ignorés."""
    return (
        Guardian.objects.for_school(school)
        .annotate(compact_phone=Replace("phone", Value(" "), Value("")))
        .filter(compact_phone=phone.replace(" ", ""))
        .order_by("created_at")
        .first()
    )


def _get_or_create_guardian(school: School, data: dict) -> Guardian:
    """Réutilise le tuteur qui a ce téléphone, en complétant ses champs vides."""
    guardian = find_by_phone(school, data["phone"])
    if guardian is None:
        fields = {key: data.get(key, "") for key in ("first_name", "last_name", "phone", "email")}
        return Guardian.objects.create(school=school, **fields)
    missing = [
        field
        for field in ("first_name", "email")
        if data.get(field) and not getattr(guardian, field)
    ]
    for field in missing:
        setattr(guardian, field, data[field])
    if missing:
        guardian.save()
    return guardian


def _account_for(guardian: Guardian, request) -> User:
    """Compte parent à relier : celui qui porte déjà cette adresse, ou un nouveau."""
    existing = User.objects.filter(email__iexact=guardian.email).first()
    if existing is None:
        fields = {key: getattr(guardian, key) for key in ("first_name", "last_name", "phone")}
        account = {"email": guardian.email, "role": User.Role.PARENT, **fields}
        return create_school_user(guardian.school, account, request)
    is_free_parent = (
        existing.role == User.Role.PARENT
        and existing.school_id == guardian.school_id
        and not hasattr(existing, "guardian_profile")
    )
    if not is_free_parent:
        raise ValidationError({"email": ["Cette adresse e-mail est déjà utilisée."]})
    return existing


def ensure_account(guardian: Guardian, request) -> list[str]:
    """Donne un compte au tuteur s'il n'en a pas ; renvoie les avertissements."""
    if guardian.user_id:
        return []
    if not limits_for(guardian.school).parent_space:
        return [NO_PARENT_SPACE.format(name=guardian)]
    if not guardian.email:
        raise ValidationError(
            {"email": ["Une adresse e-mail est nécessaire à la création du compte."]}
        )
    guardian.user = _account_for(guardian, request)
    guardian.save()
    return []


def set_guardians(student: Student, items: list[dict], request) -> tuple[dict, list[str]]:
    """Remplace les tuteurs de l'élève. Renvoie les changements et avertissements."""
    links = {link.guardian_id: link for link in student.student_guardians.all()}
    added, kept, warnings = [], set(), []
    for item in items:
        guardian = _get_or_create_guardian(student.school, item)
        if item.get("create_account"):
            try:
                warnings += ensure_account(guardian, request)
            except ValidationError as exc:
                raise ValidationError({"guardians": exc.detail["email"]}) from exc
        kept.add(guardian.id)
        link = links.get(guardian.id)
        if link is None:
            _link(student, guardian, item.get("relationship"))
            added.append(str(guardian.id))
        elif "relationship" in item and link.relationship != item["relationship"]:
            link.relationship = item["relationship"]
            link.save()
    removed = [link for guardian_id, link in links.items() if guardian_id not in kept]
    for link in removed:
        link.delete()
    changes = {"added": added, "removed": [str(link.guardian_id) for link in removed]}
    return changes, warnings


def _link(student: Student, guardian: Guardian, relationship: str | None) -> StudentGuardian:
    return StudentGuardian.objects.create(
        school=student.school,
        student=student,
        guardian=guardian,
        relationship="TUTOR" if relationship is None else relationship,
    )


@transaction.atomic
def attach_guardian(student: Student, data: dict, request) -> tuple[StudentGuardian, list[str]]:
    """Rattache un tuteur existant (`guardian_id`) ou décrit par ses coordonnées."""
    school = lock_school(student.school)
    if data.get("guardian_id"):
        guardian = Guardian.objects.for_school(school).filter(pk=data["guardian_id"]).first()
        if guardian is None:
            raise NotFound("Tuteur introuvable.")
    else:
        guardian = _get_or_create_guardian(school, data)
    if StudentGuardian.objects.filter(student=student, guardian=guardian).exists():
        raise AcademicConflictError(
            "Ce tuteur est déjà rattaché à cet élève.", code="guardian_already_linked"
        )
    warnings = ensure_account(guardian, request) if data.get("create_account") else []
    link = _link(student, guardian, data.get("relationship"))
    record_audit(
        request,
        action="attach_guardian",
        entity_type="Student",
        entity_id=student.id,
        metadata={"guardian": str(guardian.id)},
        school=school,
    )
    return link, warnings


@transaction.atomic
def detach_guardian(student: Student, guardian_id, request) -> None:
    """Retire un tuteur ; un élève en garde toujours au moins un."""
    school = lock_school(student.school)
    links = StudentGuardian.objects.filter(student=student)
    link = links.filter(guardian_id=guardian_id).first()
    if link is None:
        raise NotFound("Tuteur non rattaché à cet élève.")
    if links.count() == 1:
        raise AcademicConflictError(
            "Un élève doit conserver au moins un tuteur rattaché.", code="last_guardian_required"
        )
    link.delete()
    record_audit(
        request,
        action="detach_guardian",
        entity_type="Student",
        entity_id=student.id,
        metadata={"guardian": str(guardian_id)},
        school=school,
    )


@transaction.atomic
def update_guardian(guardian: Guardian, data: dict, request) -> tuple[Guardian, list[str]]:
    """Modifie la fiche d'un tuteur, partagée par tous ses enfants."""
    school = lock_school(guardian.school)
    data = dict(data)
    create_account = data.pop("create_account", False)
    changed = sorted(key for key, value in data.items() if getattr(guardian, key) != value)
    if "phone" in changed:
        other = find_by_phone(school, data["phone"])
        if other is not None and other.pk != guardian.pk:
            raise BusinessError(
                "Un autre tuteur de l'école a déjà ce numéro de téléphone.",
                code="guardian_phone_exists",
            )
    for field in changed:
        setattr(guardian, field, data[field])
    if changed:
        guardian.save()
        record_audit(
            request,
            action="update_guardian",
            entity_type="Guardian",
            entity_id=guardian.id,
            # Noms de champs seulement : les coordonnées ne vont pas dans l'audit.
            metadata={"fields": changed},
            school=school,
        )
    warnings = ensure_account(guardian, request) if create_account else []
    return guardian, warnings
