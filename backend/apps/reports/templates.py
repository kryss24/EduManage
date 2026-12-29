"""Lecture des modèles : celui en service, et sa mise en page."""

from __future__ import annotations

from apps.tenants.models import School

from .models import DocumentTemplate, TemplateVersion
from .pdf.zones import Layout
from .template_import import erase


def templates_of(school: School):
    return DocumentTemplate.objects.for_school(school).filter(archived_at__isnull=True)


def used_version(school_id, kind: str) -> TemplateVersion | None:
    """Version en service ; `None` : modèle d'EduManage."""
    return (
        TemplateVersion.objects.filter(
            template__school=school_id, template__kind=kind, template__is_used=True
        )
        .select_related("template")
        .order_by("-number")
        .first()
    )


def layout_of(template: DocumentTemplate, zones: list[dict]) -> Layout:
    backgrounds = {
        side: erase(bytes(data), template.width, [z for z in zones if z["side"] == side])
        for side, data in template.pages.values_list("side", "data")
    }
    return Layout(template.width, template.height, zones, backgrounds)


def version_layout(version: TemplateVersion | None, known: dict) -> Layout | None:
    """`None` sans modèle. `known` garde les fonds déjà lus pendant un export."""
    if version is None:
        return None
    if version.pk not in known:
        known[version.pk] = layout_of(version.template, version.zones)
    return known[version.pk]
