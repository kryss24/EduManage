"""Écrit les informations d'un élève aux emplacements choisis par l'école."""

from __future__ import annotations

import io
from collections.abc import Callable
from dataclasses import dataclass, field
from functools import cached_property

from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.lib.colors import HexColor, black, white
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen.canvas import Canvas

from .base import BOLD, REGULAR, RULING, clean, draw_image, register_fonts

_SMALLEST = 4  # points
_LEADING = 1.25


@dataclass
class Layout:
    """Un document et ses zones, en millimètres ; `backgrounds` : `{face: JPEG}`."""

    width: float
    height: float
    zones: list[dict]
    backgrounds: dict[str, bytes] = field(default_factory=dict)
    # Dessin d'une face sans fond importé : la carte d'EduManage.
    decorate: Callable[[Canvas, str], None] | None = None

    @cached_property
    def readers(self) -> dict[str, ImageReader]:
        """Un seul décodage par fond, même pour toute une classe."""
        return {side: ImageReader(io.BytesIO(data)) for side, data in self.backgrounds.items()}

    @property
    def size(self) -> tuple[float, float]:
        return self.width * mm, self.height * mm


@dataclass
class Content:
    """Ce qui est écrit pour un élève, par clé de zone."""

    texts: dict[str, str]
    images: dict[str, bytes] = field(default_factory=dict)
    marks: list[dict[str, str]] = field(default_factory=list)  # `{colonne: texte}`


def fit(text: str, font: str, size: float, width: float) -> tuple[str, float]:
    """Réduit le texte jusqu'à ce qu'il tienne ; ne le coupe qu'en dernier recours."""
    natural = stringWidth(text, font, size)
    if natural > width:
        size = max(_SMALLEST, size * width / natural)
    if stringWidth(text, font, size) <= width + 0.01:
        return text, size
    while text and stringWidth(f"{text}…", font, size) > width:
        text = text[:-1]
    return f"{text.rstrip()}…", size


def _write(canvas, text, box, size, *, bold=False, align="left", color="#032b61") -> None:
    """Une ligne, centrée en hauteur dans `box` (points, depuis le coin en bas à gauche)."""
    x, y, width, height = box
    font = BOLD if bold else REGULAR
    text, size = fit(clean(text), font, min(size, height / _LEADING), width)
    canvas.setFont(font, size)
    canvas.setFillColor(HexColor(color))
    baseline = y + (height - size) / 2 + size * 0.22
    if align == "center":
        canvas.drawCentredString(x + width / 2, baseline, text)
    elif align == "right":
        canvas.drawRightString(x + width, baseline, text)
    else:
        canvas.drawString(x, baseline, text)


def _signature(canvas, zone, box, content) -> None:
    """Signature et cachet côte à côte, en partie superposés ; le nom dessous."""
    x, y, width, height = box
    name = content.texts.get("head_name", "")
    label = min(height * 0.25, 14) if name else 0
    if image := content.images.get("signature"):
        draw_image(canvas, image, x, y + label, width * 0.65, height - label, over_text=True)
    if image := content.images.get("stamp"):
        draw_image(
            canvas, image, x + width * 0.45, y + label, width * 0.55, height - label, over_text=True
        )
    if name:
        _write(canvas, name, (x, y, width, label), zone["size"], **_style(zone))


def _qr(canvas, text: str, box) -> None:
    """Carré centré dans `box`, avec le fond blanc sans lequel un téléphone ne lit rien."""
    x, y, width, height = box
    widget = QrCodeWidget(text, barLevel="M")
    widget.qr.make()
    modules = widget.qr.modules
    margin = 4
    side = min(width, height)
    step = side / (len(modules) + 2 * margin)
    left, top = x + (width - side) / 2, y + (height + side) / 2
    canvas.setFillColor(white)
    canvas.rect(left, top - side, side, side, stroke=0, fill=1)
    canvas.setFillColor(black)
    path = canvas.beginPath()
    for row, cells in enumerate(modules):
        for column, is_dark in enumerate(cells):
            if is_dark:
                corner = top - (row + margin + 1) * step
                path.rect(left + (column + margin) * step, corner, step, step)
    canvas.drawPath(path, stroke=0, fill=1)


def _style(zone: dict) -> dict:
    return {key: zone[key] for key in ("bold", "align", "color")}


def _marks(canvas, zone, box, content, titles) -> None:
    """Les lignes se resserrent si elles ne tiennent pas : le document garde une page."""
    x, y, _, height = box
    rows = [titles, *content.marks] if zone["header"] else content.marks
    if not rows:
        return
    row = min(zone["row_height"] * mm, height / len(rows))
    top = y + height
    canvas.setStrokeColor(RULING)
    canvas.setLineWidth(0.5)
    for index, cells in enumerate(rows):
        left, bottom = x, top - (index + 1) * row
        is_title = zone["header"] and index == 0
        for column in zone["columns"]:
            width, key = column["width"] * mm, column["key"]
            if zone["borders"]:
                canvas.rect(left, bottom, width, row)
            align = "left" if key in ("subject", "teacher", "appreciation") else "center"
            _write(
                canvas,
                cells[key],
                (left + 3, bottom, max(width - 6, 1), row),
                zone["size"],
                bold=is_title or zone["bold"],
                align=align,
                color=zone["color"],
            )
            left += width


def draw_side(canvas, layout: Layout, side: str, content: Content, titles=None) -> None:
    """Une face, dont le coin en bas à gauche est l'origine du canevas."""
    register_fonts()
    page_width, page_height = layout.size
    if reader := layout.readers.get(side):
        canvas.drawImage(reader, 0, 0, page_width, page_height)
    if layout.decorate:
        layout.decorate(canvas, side)
    for zone in layout.zones:
        if zone["side"] != side:
            continue
        key, height = zone["key"], zone["height"] * mm
        box = (zone["x"] * mm, page_height - zone["y"] * mm - height, zone["width"] * mm, height)
        if key == "marks":
            _marks(canvas, zone, box, content, titles or {})
        elif key == "head_signature":
            _signature(canvas, zone, box, content)
        elif key in ("photo", "logo"):
            if image := content.images.get(key):
                draw_image(canvas, image, *box)
        elif key == "qr_code":
            if text := content.texts.get(key):
                _qr(canvas, text, box)
        elif text := content.texts.get(key):
            _write(canvas, text, box, zone["size"], **_style(zone))
