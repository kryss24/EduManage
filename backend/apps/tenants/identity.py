"""Identité visuelle d'une école : logo, cachet et signature du responsable."""

from __future__ import annotations

from django.db import transaction

from apps.core.audit import record_audit
from apps.core.uploads import ProcessedImage, process_image
from apps.tenants.models import School, SchoolImage
from apps.tenants.plans import ensure_feature, limits_for

Kind = SchoolImage.Kind


def printable_images(school: School) -> dict[str, bytes]:
    """`{type: image}` à imprimer. Un logo n'est imprimé que si l'offre l'inclut."""
    images = dict(SchoolImage.objects.for_school(school).values_list("kind", "data"))
    if not limits_for(school).logo:
        images.pop(Kind.LOGO, None)
    return {kind: bytes(data) for kind, data in images.items()}


def store_image(school: School, kind: str, image: ProcessedImage) -> None:
    SchoolImage.objects.update_or_create(
        school=school,
        kind=kind,
        defaults={
            "data": image.data,
            "content_type": image.content_type,
            "byte_size": len(image.data),
            "sha256": image.sha256,
        },
    )


def _audit(request, school: School, kind: str, **metadata) -> None:
    record_audit(
        request,
        action="update_school_identity",
        entity_type="School",
        entity_id=school.id,
        metadata={"image": kind, **metadata},
        school=school,
    )


def save_image(school: School, kind: str, upload, request) -> None:
    if kind == Kind.LOGO:
        ensure_feature(school, "logo")
    image = process_image(upload)  # hors transaction : le décodage peut être long
    with transaction.atomic():
        # Deux premiers envois simultanés s'attendent au lieu d'entrer en conflit.
        School.objects.select_for_update(no_key=True).get(pk=school.pk)
        store_image(school, kind, image)
        _audit(request, school, kind, sha256=image.sha256)


@transaction.atomic
def delete_image(school: School, kind: str, request) -> None:
    if SchoolImage.objects.for_school(school).filter(kind=kind).delete()[0]:
        _audit(request, school, kind, deleted=True)
