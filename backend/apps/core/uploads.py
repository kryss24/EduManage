"""Contrôle et ré-encodage des images envoyées (photos, logo, cachet, signature).

Rien du fichier reçu n'est conservé : l'image est décodée puis redessinée sur
un fond neuf, ce qui supprime métadonnées (dont la position GPS) et contenus
cachés. Ne pas utiliser `PIL.ImageMath` ici (voir docs/securite.md, section 6).
"""

import hashlib
import io
from dataclasses import dataclass

from PIL import Image, ImageOps
from rest_framework.exceptions import APIException

from apps.core.models import MAX_STORED_IMAGE_BYTES

MAX_UPLOAD_BYTES = 2 * 1024 * 1024
MAX_SIDE = 8000
MAX_PIXELS = 24_000_000
OUTPUT_SIDE = 400
CONTENT_TYPE = "image/jpeg"
_ENCODINGS = [(400, 85), (400, 75), (400, 60), (400, 45), (300, 45), (200, 40)]
DECODING_ERRORS = (
    OSError,
    SyntaxError,
    ValueError,
    EOFError,
    IndexError,
    Image.DecompressionBombError,
)


class ImageError(APIException):
    """Refus d'une image : `{"<champ>": ["..."], "code": "..."}`."""

    status_code = 400

    def __init__(self, message: str, code: str = "invalid_image_format", field: str = "image"):
        super().__init__(detail=message, code=code)
        self.detail = {field: [message], "code": code}


@dataclass(frozen=True)
class ProcessedImage:
    data: bytes
    content_type: str
    sha256: str


def decode_image(raw: bytes, field: str, side: int = OUTPUT_SIDE * 2) -> Image.Image:
    """Image redressée, réduite à `side` pixels et décodée d'après son contenu réel."""
    # Seuls les décodeurs PNG et JPEG sont essayés, quel que soit le nom du fichier.
    with Image.open(io.BytesIO(raw), formats=["PNG", "JPEG"]) as image:
        width, height = image.size  # lu dans l'en-tête, avant tout décodage
        if max(width, height) > MAX_SIDE or width * height > MAX_PIXELS:
            raise ImageError(
                "Les dimensions de l'image sont trop grandes.", "image_dimensions_too_large", field
            )
        # JPEG : décode directement à une taille réduite, pour ménager la mémoire.
        image.draft("RGB", (side, side))
        image.thumbnail((side, side))
        upright = ImageOps.exif_transpose(image).convert("RGBA")
    clean = Image.new("RGB", upright.size, "white")
    clean.paste(upright, mask=upright.getchannel("A"))
    return clean


def _encode(image: Image.Image) -> bytes:
    """JPEG le moins compressé qui tient dans la taille permise."""
    data = b""
    for side, quality in _ENCODINGS:
        resized = image.copy()
        resized.thumbnail((side, side))
        output = io.BytesIO()
        resized.save(output, "JPEG", quality=quality, optimize=True)
        data = output.getvalue()
        if len(data) <= MAX_STORED_IMAGE_BYTES:
            break
    return data


def process_image(upload, field: str = "image") -> ProcessedImage:
    """Valide le fichier envoyé dans `field` et renvoie la version à conserver."""
    if upload is None:
        raise ImageError("Aucun fichier image fourni.", field=field)
    if upload.size > MAX_UPLOAD_BYTES:
        raise ImageError(
            "L'image dépasse la taille maximale autorisée de 2 Mo.", "file_too_large", field
        )
    try:
        data = _encode(decode_image(upload.read(), field))
    except DECODING_ERRORS as exc:
        raise ImageError(
            "Format non supporté. Utilisez un fichier PNG ou JPG valide.", field=field
        ) from exc
    return ProcessedImage(data, CONTENT_TYPE, hashlib.sha256(data).hexdigest())
