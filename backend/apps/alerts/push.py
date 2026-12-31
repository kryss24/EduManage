"""Envoi d'un message à un téléphone, chiffré pour son navigateur (Web Push).

Le service du navigateur transporte le message sans pouvoir le lire.
"""

from __future__ import annotations

import base64
import json
import logging
from functools import cache
from urllib.parse import urlsplit

import requests
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from django.conf import settings
from py_vapid import Vapid
from pywebpush import WebPushException, webpush

from .models import PushDevice

logger = logging.getLogger(__name__)

# Le serveur n'écrit qu'à ces services : l'adresse vient du téléphone, donc de n'importe qui.
HOSTS = {"fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"}
HOST_SUFFIXES = (".push.apple.com", ".notify.windows.com")
TIMEOUT = 5  # secondes
KEEP_FOR = 6 * 60 * 60  # secondes : un téléphone éteint reçoit l'alerte en se rallumant
DISCREET = "Vous avez un message de l'école."


class DeviceGone(Exception):
    """Le navigateur ne veut plus d'alertes : l'application a été retirée, par exemple."""


class PushFailed(Exception):
    """Service injoignable ou refus passager."""


def is_allowed(endpoint: str) -> bool:
    try:
        url = urlsplit(endpoint)
        port = url.port
    except ValueError:
        return False
    host = url.hostname or ""
    known = host in HOSTS or host.endswith(HOST_SUFFIXES)
    return url.scheme == "https" and port in (None, 443) and not url.username and known


@cache
def _key(private_key: str) -> Vapid:
    return Vapid.from_string(private_key)


def public_key() -> str | None:
    """Clé que le navigateur demande pour s'abonner ; `None` : alertes non configurées."""
    if not settings.PUSH_PRIVATE_KEY:
        return None
    point = _key(settings.PUSH_PRIVATE_KEY).public_key.public_bytes(
        Encoding.X962, PublicFormat.UncompressedPoint
    )
    return base64.urlsafe_b64encode(point).rstrip(b"=").decode()


def _contact() -> str:
    """Adresse demandée par ces services : celle du site, jamais celle d'une personne."""
    site = settings.FRONTEND_BASE_URL
    return site if site.startswith("https://") else "mailto:ne-pas-repondre@localhost"


def send(device: PushDevice, *, title: str, text: str, link: str, tag: str) -> None:
    """Sur un téléphone discret, ni l'école ni l'enfant ne sont nommés."""
    if device.discreet:
        title, text = "EduManage", DISCREET
    content = json.dumps({"title": title, "body": text, "url": link, "tag": tag})
    with requests.Session() as session:
        session.max_redirects = 0
        try:
            webpush(
                {
                    "endpoint": device.endpoint,
                    "keys": {"p256dh": device.p256dh, "auth": device.auth},
                },
                content,
                vapid_private_key=_key(settings.PUSH_PRIVATE_KEY),
                vapid_claims={"sub": _contact()},
                ttl=KEEP_FOR,
                headers={"Urgency": "high"},
                timeout=TIMEOUT,
                requests_session=session,
            )
        except WebPushException as error:
            status = getattr(error.response, "status_code", None)
            if status in (404, 410):
                raise DeviceGone from None
            # Sans l'adresse ni le texte : le journal ne doit pas les contenir.
            logger.warning("push_refused", extra={"status": status})
            raise PushFailed from None
        except (requests.RequestException, ValueError):
            logger.warning("push_failed")
            raise PushFailed from None
