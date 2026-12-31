"""File d'attente des alertes, vidée par `run_worker`.

L'enseignant qui termine son appel n'attend jamais les services des téléphones.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.core.rls import AdminReason, admin_context

from .models import PushDelivery, PushDevice
from .push import KEEP_FOR, DeviceGone, PushFailed, send

BATCH = 50
MAX_ATTEMPTS = 3
RETRY_AFTER = timedelta(minutes=2)


def forget_device(device: PushDevice) -> None:
    """Avec ses alertes en attente, de n'importe quelle école."""
    with admin_context(AdminReason.PHONE_ALERTS):
        device.delete()


def queue_alerts(rows) -> None:
    """`rows` : couples `(notification, texte)` déjà enregistrés."""
    if not settings.PUSH_PRIVATE_KEY:
        return
    devices = defaultdict(list)
    for device in PushDevice.objects.filter(user__in={row.user_id for row, _text in rows}):
        devices[device.user_id].append(device)
    now = timezone.now()
    PushDelivery.objects.bulk_create(
        [
            PushDelivery(
                school_id=row.school_id, device=device, notification=row, text=text, due_at=now
            )
            for row, text in rows
            for device in devices[row.user_id]
        ],
        batch_size=500,
    )


@transaction.atomic
@admin_context(AdminReason.WORKER)
def _claim() -> list[PushDelivery]:
    """Réserve un lot. Si le processus meurt, un autre le reprend après `RETRY_AFTER`."""
    now = timezone.now()
    PushDelivery.objects.filter(created_at__lt=now - timedelta(seconds=KEEP_FOR)).delete()
    due = PushDelivery.objects.filter(due_at__lte=now).select_for_update(
        skip_locked=True, of=("self",)
    )
    batch = list(
        due.select_related("device__user", "notification__school").order_by("due_at")[:BATCH]
    )
    PushDelivery.objects.filter(pk__in=[item.pk for item in batch]).update(due_at=now + RETRY_AFTER)
    return batch


@admin_context(AdminReason.WORKER)
def _finish(item: PushDelivery, *, again: bool) -> None:
    item.attempts += 1
    if again and item.attempts < MAX_ATTEMPTS:
        PushDelivery.objects.filter(pk=item.pk).update(attempts=item.attempts)
    else:
        PushDelivery.objects.filter(pk=item.pk).delete()


def _deliver(item: PushDelivery) -> bool:
    device, notification = item.device, item.notification
    if not device.user.is_active:
        _finish(item, again=False)
        return False
    try:
        send(
            device,
            title=notification.school.name,
            text=item.text,
            link=notification.link,
            tag=str(notification.pk),
        )
    except DeviceGone:
        forget_device(device)
        return False
    except PushFailed:
        _finish(item, again=True)
        return False
    _finish(item, again=False)
    return True


def send_pending(should_stop=lambda: False) -> int:
    """Envoie les alertes dues et rend le nombre de réussites."""
    if not settings.PUSH_PRIVATE_KEY:
        return 0
    sent = 0
    while not should_stop() and (batch := _claim()):
        sent += sum(_deliver(item) for item in batch if not should_stop())
    return sent
