"""Éléments communs aux documents : polices, couleurs, textes sûrs, filigrane."""

from __future__ import annotations

import io
import unicodedata
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib.colors import HexColor
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph

FONTS = Path(__file__).parent / "fonts"
REGULAR, BOLD, SCRIPT = "NotoSans-Regular", "NotoSans-Bold", "PlaywriteFRModerne-Regular"

INK = HexColor("#032b61")
MUTED = HexColor("#5b6472")
RULING = HexColor("#a9b8cf")
PALE = HexColor("#eef3fa")
RED = HexColor("#c2412d")
DANGER = HexColor("#b91c1c")


@dataclass(frozen=True)
class Letterhead:
    """Ce que l'école imprime sur ses documents."""

    name: str
    city: str
    address: str = ""
    phone: str = ""
    head_name: str = ""
    head_title: str = ""
    images: dict[str, bytes] = field(default_factory=dict)

    @property
    def contact(self) -> str:
        return " · ".join(part for part in (self.address, self.phone) if part)


@lru_cache(maxsize=1)
def register_fonts() -> None:
    """Une seule lecture des fichiers par processus."""
    for name in (REGULAR, BOLD, SCRIPT):
        pdfmetrics.registerFont(TTFont(name, FONTS / f"{name}.ttf"))
    pdfmetrics.registerFontFamily(REGULAR, normal=REGULAR, bold=BOLD, italic=REGULAR)


def clean(text) -> str:
    """Texte sans caractère de contrôle, accents composés, sur une ligne."""
    composed = unicodedata.normalize("NFC", str(text))
    visible = "".join(
        " " if char.isspace() and char != "\u00a0" else char
        for char in composed
        if char.isspace() or unicodedata.category(char) not in ("Cc", "Cf", "Cs")
    )
    return " ".join(part for part in visible.split(" ") if part)


def markup(text) -> str:
    """Texte à placer dans un `Paragraph` : ses balises éventuelles sont neutralisées."""
    return escape(clean(text))


def handwritten(text) -> str:
    """Cursive d'écolier, sauf si elle ne connaît pas toutes les lettres (ɛ, ɔ…)."""
    register_fonts()
    glyphs = pdfmetrics.getFont(SCRIPT).face.charToGlyph
    known = all(ord(char) in glyphs for char in clean(text))
    return f'<font name="{SCRIPT if known else BOLD}">{markup(text)}</font>'


def paragraph(content: str, size=9, font=REGULAR, color=INK, align=0, leading=None) -> Paragraph:
    """`content` doit déjà être passé par `markup` ou `handwritten`."""
    register_fonts()
    style = ParagraphStyle(
        "texte",
        fontName=font,
        fontSize=size,
        leading=leading or size * 1.45,
        textColor=color,
        alignment=align,
        splitLongWords=True,
    )
    return Paragraph(content, style)


def watermark(canvas, text: str, color, size: int) -> None:
    """Grand texte transparent en travers de la page, par-dessus le contenu."""
    register_fonts()
    width, height = canvas._pagesize
    canvas.saveState()
    canvas.translate(width / 2, height / 2)
    canvas.rotate(35)
    canvas.setFillColor(color, alpha=0.14)
    canvas.setFont(BOLD, size)
    canvas.drawCentredString(0, -size / 3, text)
    canvas.restoreState()


def draw_image(canvas, data: bytes, x, y, width, height, over_text=False) -> None:
    """Image entière dans le cadre. `over_text` : son fond blanc devient transparent."""
    canvas.saveState()
    if over_text:
        canvas.setBlendMode("Multiply")
    canvas.drawImage(
        ImageReader(io.BytesIO(data)), x, y, width, height, preserveAspectRatio=True, anchor="c"
    )
    canvas.restoreState()
