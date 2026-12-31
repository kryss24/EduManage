"""Cartes d'élève : carte d'EduManage, et planches A4 à découper."""

from __future__ import annotations

import io
from dataclasses import dataclass

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen.canvas import Canvas

from .base import BOLD, INK, MUTED, REGULAR, RULING, clean, register_fonts
from .zones import Content, Layout, draw_side

FRONT, BACK = "front", "back"
_COLUMNS = 2
_GAPS = {10: 3 * mm, 8: 8 * mm}  # espace entre les cartes, par nombre de cartes


def _zone(key, side, x, y, width, height, size=8, bold=False, align="left", color="#032b61"):
    return {
        "key": key,
        "side": side,
        "x": x,
        "y": y,
        "width": width,
        "height": height,
        "size": size,
        "bold": bold,
        "align": align,
        "color": color,
    }


def _decorate(canvas, side: str) -> None:
    """Cadre, filet et libellés de la carte d'EduManage."""
    width, height = 85.6 * mm, 54 * mm
    canvas.setStrokeColor(RULING)
    canvas.setLineWidth(0.6)
    canvas.roundRect(0.3, 0.3, width - 0.6, height - 0.6, 3 * mm)
    canvas.setFillColor(MUTED)
    if side == BACK:
        canvas.setFont(REGULAR, 7)
        text = "En cas de perte, merci de rapporter cette carte à l'école."
        canvas.drawCentredString(width / 2, height - 26 * mm, text)
        return
    canvas.setStrokeColor(INK)
    canvas.line(4 * mm, height - 13.5 * mm, width - 4 * mm, height - 13.5 * mm)
    canvas.setStrokeColor(RULING)
    # Le cadre reste vide sans photo : l'école peut y coller la sienne.
    canvas.rect(4 * mm, height - 48 * mm, 24 * mm, 31 * mm)
    canvas.setFont(REGULAR, 6)
    for label, y in (("Classe", 28), ("Né(e) le", 35.5), ("Matricule", 43)):
        canvas.drawString(32 * mm, height - y * mm, label)


STANDARD_CARD = Layout(
    85.6,
    54,
    [
        _zone("logo", FRONT, 4, 3, 9, 9),
        _zone("school_name", FRONT, 15, 4, 46, 7, 9, bold=True),
        _zone("year", FRONT, 62, 4, 19.6, 7, 7, align="right", color="#5b6472"),
        _zone("photo", FRONT, 4.3, 17.3, 23.4, 30.4),
        _zone("student_name", FRONT, 32, 16.5, 49, 7, 11, bold=True),
        _zone("classroom", FRONT, 43, 24.5, 18.5, 5, 9),
        _zone("birth_date", FRONT, 43, 32, 18.5, 5, 9),
        _zone("matricule", FRONT, 43, 39.5, 18.5, 5, 9, bold=True),
        _zone("qr_code", FRONT, 62, 25.5, 21, 21),
        _zone("school_contact", BACK, 6, 9, 73.6, 6, 8, align="center"),
        _zone("head_signature", BACK, 45, 29, 34, 21, 7, align="center"),
    ],
    decorate=_decorate,
)


@dataclass(frozen=True)
class SheetOptions:
    per_page: int = 10
    both_sides: bool = False
    crop_marks: bool = True


def _place(canvas, layout: Layout, side: str, content: Content) -> None:
    """Une carte en hauteur est couchée : la planche est la même pour les deux sens."""
    canvas.saveState()
    if layout.height > layout.width:
        canvas.translate(layout.size[1], 0)
        canvas.rotate(90)
    draw_side(canvas, layout, side, content)
    canvas.restoreState()


def _crop_marks(canvas, width, height) -> None:
    """Traits hors de la carte, à chacun de ses coins."""
    canvas.setStrokeColor(MUTED)
    canvas.setLineWidth(0.3)
    near, far = 0.3 * mm, 1.4 * mm
    for x, outward in ((0, -1), (width, 1)):
        for y, up in ((0, -1), (height, 1)):
            canvas.line(x + outward * near, y, x + outward * far, y)
            canvas.line(x, y + up * near, x, y + up * far)


def _sheet(canvas, layout, side, contents, options) -> None:
    width, height = max(layout.size), min(layout.size)
    rows, gap = options.per_page // _COLUMNS, _GAPS[options.per_page]
    left = (A4[0] - _COLUMNS * width - (_COLUMNS - 1) * gap) / 2
    top = (A4[1] + rows * height + (rows - 1) * gap) / 2
    for index, content in enumerate(contents):
        row, column = divmod(index, _COLUMNS)
        if side == BACK:  # feuille retournée sur son grand côté
            column = _COLUMNS - 1 - column
        canvas.saveState()
        canvas.translate(left + column * (width + gap), top - height - row * (height + gap))
        _place(canvas, layout, side, content)
        if options.crop_marks:
            _crop_marks(canvas, width, height)
        canvas.restoreState()
    canvas.showPage()


def render_cards(layout: Layout, contents: list[Content], options: SheetOptions, title="") -> bytes:
    """Avec deux faces, chaque planche de rectos est suivie de ses versos."""
    register_fonts()
    output = io.BytesIO()
    canvas = Canvas(output, pagesize=A4, invariant=1)
    canvas.setTitle(clean(title))
    for start in range(0, len(contents), options.per_page):
        batch = contents[start : start + options.per_page]
        for side in (FRONT, BACK) if options.both_sides else (FRONT,):
            _sheet(canvas, layout, side, batch, options)
    canvas.save()
    return output.getvalue()


def render_card_example(layout: Layout, content: Content, sides: list[str]) -> bytes:
    """Une page par face, à la taille de la carte."""
    register_fonts()
    output = io.BytesIO()
    canvas = Canvas(output, pagesize=layout.size, invariant=1)
    canvas.setTitle("Exemple de carte d'élève")
    for side in sides:
        draw_side(canvas, layout, side, content)
        canvas.setFont(BOLD, 5)
        canvas.setFillColor(MUTED)
        canvas.drawCentredString(layout.size[0] / 2, 2, "EXEMPLE")
        canvas.showPage()
    canvas.save()
    return output.getvalue()
