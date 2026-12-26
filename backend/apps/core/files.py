"""Réponses binaires (images, PDF, archives) des vues DRF."""

from __future__ import annotations

import re
import unicodedata

from django.http import HttpResponse
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response


class ImageRenderer(JSONRenderer):
    """Accepte `Accept: image/*` ; l'image elle-même est renvoyée telle quelle."""

    media_type = "image/*"
    format = "image"


class PdfRenderer(JSONRenderer):
    media_type = "application/pdf"
    format = "pdf"


class ZipRenderer(JSONRenderer):
    media_type = "application/zip"
    format = "zip"


class JsonErrorsMixin:
    """Tout ce qui n'est pas le fichier reste du JSON, même si le client a demandé
    un PDF ou une image : une erreur, ou la réponse à un envoi."""

    def finalize_response(self, request, response, *args, **kwargs):
        if isinstance(response, Response):
            response.content_type = "application/json"
        return super().finalize_response(request, response, *args, **kwargs)


def safe_name(text: str) -> str:
    """Partie d'un nom de fichier : lettres sans accent, chiffres, `-` et `_`.

    Ni séparateur de dossier, ni point, ni guillemet, ni saut de ligne.
    """
    plain = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^A-Za-z0-9_]+", "-", plain).strip("-")[:60] or "document"


def image_response(data: bytes, content_type: str) -> HttpResponse:
    response = HttpResponse(data, content_type=content_type)
    response["Cache-Control"] = "private, max-age=300"
    response["X-Content-Type-Options"] = "nosniff"
    response["Content-Disposition"] = "inline"
    return response


def download_response(data: bytes, content_type: str, filename: str) -> HttpResponse:
    """`filename` doit être fait de parties passées par `safe_name`."""
    response = HttpResponse(data, content_type=content_type)
    # Un reçu peut être annulé, un poste peut être partagé : rien n'est gardé.
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    return response
