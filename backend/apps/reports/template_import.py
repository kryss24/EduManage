"""Document envoyé par une école, vierge ou déjà rempli : contrôlé, puis redessiné en image.

Rien du fichier reçu n'est conservé, comme pour les photos : un PDF peut contenir des
scripts, des liens ou des pièces jointes. L'image est aussi ce que l'éditeur affiche.
"""

from __future__ import annotations

import io
from dataclasses import dataclass
from threading import Lock

import pypdfium2 as pdfium
from PIL import Image, ImageDraw

from apps.core.uploads import DECODING_ERRORS, ImageError, decode_image

from .models import MAX_BACKGROUND_BYTES, DocumentTemplate

Kind = DocumentTemplate.Kind

# Le serveur refuse une requête de plus de 5 Mo.
MAX_UPLOAD_BYTES = 4 * 1024 * 1024
# Petit côté, grand côté en millimètres, et points par pouce de l'image gardée.
_FORMATS = {
    Kind.REPORT_CARD: (210, 297, 200),
    Kind.STUDENT_CARD: (54, 85.6, 300),
    Kind.HONOR_ROLL: (210, 297, 200),
}
_MAX_PAGES = {Kind.REPORT_CARD: 1, Kind.STUDENT_CARD: 2, Kind.HONOR_ROLL: 1}
_PDF_LOCK = Lock()  # la bibliothèque PDF ne supporte pas deux fils à la fois
_UNREADABLE = "Fichier illisible. Envoyez un PDF sans mot de passe, ou une image PNG ou JPG."


@dataclass(frozen=True)
class Background:
    """Faces en JPEG, exactement aux proportions du document."""

    width: float
    height: float
    sides: list[bytes]


def _pdf_pages(raw: bytes, field: str, kind: str, pixels: int) -> list[Image.Image]:
    try:
        with _PDF_LOCK, pdfium.PdfDocument(raw) as document:
            if len(document) > _MAX_PAGES[kind]:
                limit = "une seule page" if _MAX_PAGES[kind] == 1 else "deux pages au plus"
                raise ImageError(f"Le PDF doit avoir {limit}.", code="too_many_pages", field=field)
            pages = []
            for page in document:
                # Taille fixe : une page immense ne prend pas plus de mémoire.
                scale = pixels / max(*page.get_size(), 1)
                pages.append(page.render(scale=scale, may_draw_forms=False).to_pil().convert("RGB"))
            return pages
    except pdfium.PdfiumError as exc:
        raise ImageError(_UNREADABLE, field=field) from exc


def _read(upload, field: str, kind: str, pixels: int) -> list[Image.Image]:
    raw = upload.read()
    if raw[:1024].lstrip().startswith(b"%PDF-"):
        return _pdf_pages(raw, field, kind, pixels)
    try:
        return [decode_image(raw, field, side=pixels)]
    except DECODING_ERRORS as exc:
        raise ImageError(_UNREADABLE, field=field) from exc


def _on_paper(image: Image.Image, size: tuple[int, int]) -> bytes:
    """Image centrée sur une feuille blanche, sans la déformer."""
    image.thumbnail(size)
    # Un document plus petit que la feuille la remplit quand même.
    ratio = min(size[0] / image.width, size[1] / image.height)
    if ratio > 1:
        image = image.resize((round(image.width * ratio), round(image.height * ratio)))
    sheet = Image.new("RGB", size, "white")
    sheet.paste(image, ((size[0] - image.width) // 2, (size[1] - image.height) // 2))
    data = b""
    for quality in (88, 75, 60, 40, 20):
        output = io.BytesIO()
        sheet.save(output, "JPEG", quality=quality, optimize=True)
        data = output.getvalue()
        if len(data) <= MAX_BACKGROUND_BYTES:
            break
    return data


def read_background(kind: str, file, back=None) -> Background:
    """`back` : verso d'une carte, s'il n'est pas la seconde page du PDF."""
    if file is None:
        raise ImageError("Aucun fichier fourni.", code="missing_file", field="file")
    if file.size + (back.size if back else 0) > MAX_UPLOAD_BYTES:
        raise ImageError("Le document dépasse 4 Mo.", code="file_too_large", field="file")
    short, long, density = _FORMATS[kind]
    pixels = round(long / 25.4 * density)
    pages = _read(file, "file", kind, pixels)
    if back is not None:
        pages += _read(back, "back", kind, pixels)
    if len(pages) > _MAX_PAGES[kind]:
        raise ImageError("Trop de pages pour ce document.", code="too_many_pages", field="back")
    # Le recto décide du sens ; le verso suit.
    landscape = pages[0].width > pages[0].height
    width, height = (long, short) if landscape else (short, long)
    size = (round(width / 25.4 * density), round(height / 25.4 * density))
    return Background(width, height, [_on_paper(page, size) for page in pages])


def erase(background: bytes, width: float, zones: list[dict]) -> bytes:
    """Peint les zones couvertes dans l'image elle-même.

    Un rectangle posé par-dessus laisserait l'ancien texte, peut-être celui d'un vrai
    élève, dans le PDF : il suffirait d'en extraire l'image.
    """
    covers = [zone for zone in zones if zone.get("cover")]
    if not covers:
        return background
    image = Image.open(io.BytesIO(background)).convert("RGB")
    pen, scale = ImageDraw.Draw(image), image.width / width
    for zone in covers:
        x, y = zone["x"] * scale, zone["y"] * scale
        corner = (x + zone["width"] * scale, y + zone["height"] * scale)
        pen.rectangle((x, y, *corner), fill=zone["cover"])
    output = io.BytesIO()
    image.save(output, "JPEG", quality=92, optimize=True)
    return output.getvalue()
