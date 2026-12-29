"""Vie d'un modèle : import, brouillon, mise en service, suppression."""

from __future__ import annotations

import hashlib

from django.db import transaction
from django.utils import timezone

from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError
from apps.grades.models import ReportCard
from apps.tenants.models import School

from .models import DocumentTemplate, TemplatePage, TemplateVersion
from .template_import import read_background
from .templates import templates_of
from .zones import ZoneKey, missing_zones

# Chaque fond pèse jusqu'à 1 Mo dans la base.
MAX_TEMPLATES = 10


def _lock(school: School) -> None:
    """Deux actions simultanées sur les modèles d'une école s'attendent."""
    School.objects.select_for_update(no_key=True).get(pk=school.pk)


def _audit(request, action: str, template: DocumentTemplate, **metadata) -> None:
    record_audit(
        request,
        action=action,
        entity_type="DocumentTemplate",
        entity_id=template.id,
        metadata={"kind": template.kind, "name": template.name, **metadata},
        school=template.school,
    )


def import_template(school: School, data: dict, request) -> DocumentTemplate:
    kind = data["kind"]
    # Hors transaction : lire un PDF peut être long.
    background = read_background(kind, data.get("file"), data.get("back"))
    label = DocumentTemplate.Kind(kind).label
    with transaction.atomic():
        _lock(school)
        if templates_of(school).filter(kind=kind).count() >= MAX_TEMPLATES:
            raise BusinessError(
                f"Vous avez déjà {MAX_TEMPLATES} modèles. Supprimez-en un avant d'en importer.",
                code="template_limit",
            )
        template = DocumentTemplate.objects.create(
            school=school,
            kind=kind,
            name=data.get("name") or f"{label} {timezone.localdate().year}",
            width=background.width,
            height=background.height,
        )
        for side, image in zip(TemplatePage.Side, background.sides, strict=False):
            TemplatePage.objects.create(
                school=school,
                template=template,
                side=side,
                data=image,
                byte_size=len(image),
                sha256=hashlib.sha256(image).hexdigest(),
            )
        _audit(request, "import_document_template", template)
    return template


def use_template(template: DocumentTemplate, request) -> None:
    """Met les zones du brouillon en service. Les bulletins déjà publiés ne changent pas."""
    with transaction.atomic():
        _lock(template.school)
        template.refresh_from_db()
        if missing := missing_zones(template.kind, template.zones):
            names = ", ".join(ZoneKey(key).label for key in missing)
            raise BusinessError(
                f"Placez d'abord : {names}.", code="template_incomplete", missing=missing
            )
        latest = template.versions.first()
        if latest is None or latest.zones != template.zones:
            TemplateVersion.objects.create(
                school=template.school,
                template=template,
                number=latest.number + 1 if latest else 1,
                zones=template.zones,
            )
        _stop_using(template.school, template.kind)
        template.is_used = True
        template.save(update_fields=["is_used", "updated_at"])
        _audit(request, "use_document_template", template, version=template.versions.first().number)


def _stop_using(school: School, kind: str) -> int:
    used = DocumentTemplate.objects.for_school(school).filter(kind=kind, is_used=True)
    return used.update(is_used=False, updated_at=timezone.now())


@transaction.atomic
def use_standard(school: School, kind: str, request) -> None:
    """Retour au document d'EduManage."""
    _lock(school)
    if _stop_using(school, kind):
        record_audit(
            request,
            action="use_standard_document",
            entity_type="School",
            entity_id=school.id,
            metadata={"kind": kind},
            school=school,
        )


@transaction.atomic
def delete_template(template: DocumentTemplate, request) -> None:
    """Gardé hors de vue tant que des bulletins publiés s'en servent."""
    _lock(template.school)
    _audit(request, "delete_document_template", template)
    if ReportCard.objects.filter(template_version__template=template).exists():
        DocumentTemplate.objects.filter(pk=template.pk).update(
            is_used=False, archived_at=timezone.now(), updated_at=timezone.now()
        )
    else:
        template.delete()
