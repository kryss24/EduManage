"""Fiche de l'éditeur, affichée dans les documents légaux."""

from django.db import transaction

from apps.core.audit import record_audit

from .models import Publisher


def get_publisher() -> Publisher:
    """Fiche enregistrée, sinon une fiche vide dont `updated_at` vaut `None`."""
    return Publisher.objects.first() or Publisher()


@transaction.atomic
def update_publisher(data: dict, request) -> Publisher:
    publisher, _ = Publisher.objects.select_for_update().get_or_create(pk=Publisher.ONLY_ID)
    fields = sorted(name for name, value in data.items() if getattr(publisher, name) != value)
    for name in fields:
        setattr(publisher, name, data[name])
    publisher.save()
    if fields:
        record_audit(request, "update_publisher", "Publisher", publisher.pk, {"fields": fields})
    return publisher
