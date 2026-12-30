"""Tableau d'honneur : document d'EduManage, ou celui de l'école."""

from __future__ import annotations

import io

from reportlab.lib.units import mm
from reportlab.pdfgen.canvas import Canvas

from .base import INK, MUTED, RED, REGULAR, RULING, SCRIPT, clean, register_fonts, watermark
from .zones import Content, Layout, draw_side

_WIDTH, _HEIGHT = 297, 210


def _zone(key, x, y, width, height, size, bold=False, align="left", color="#032b61"):
    return {
        "key": key,
        "side": "front",
        "x": x,
        "y": y,
        "width": width,
        "height": height,
        "size": size,
        "bold": bold,
        "align": align,
        "color": color,
    }


def _decorate(canvas, _side) -> None:
    """Double filet, titre en cursive et emplacements des signatures."""
    width, height = _WIDTH * mm, _HEIGHT * mm
    canvas.setStrokeColor(INK)
    canvas.setLineWidth(0.8)
    for margin in (9 * mm, 11 * mm):
        canvas.rect(margin, margin, width - 2 * margin, height - 2 * margin)
    canvas.setStrokeColor(RULING)
    for y in (43, 157):
        canvas.line(22 * mm, height - y * mm, width - 22 * mm, height - y * mm)
    canvas.setFillColor(INK)
    canvas.setFont(SCRIPT, 34)
    canvas.drawCentredString(width / 2, height - 68 * mm, "Tableau d'honneur")
    canvas.setFillColor(MUTED)
    canvas.setFont(REGULAR, 14)
    canvas.drawCentredString(width / 2, height - 82 * mm, "décerné à")
    canvas.setFont(REGULAR, 11)
    canvas.drawCentredString(width / 2, height - 165 * mm, "L'enseignant")
    canvas.drawCentredString(235 * mm, height - 165 * mm, "La direction")
    canvas.setDash(1, 2)
    canvas.line(width / 2 - 25 * mm, 24 * mm, width / 2 + 25 * mm, 24 * mm)
    canvas.setDash()


_COMMON = [
    _zone("logo", 22, 18, 28, 21, 10),
    _zone("school_name", 92, 22, 113, 12, 18, bold=True, align="center"),
    _zone("year_line", 207, 23, 68, 9, 11, align="right", color="#5b6472"),
    _zone("issued_on", 22, 176, 75, 9, 11),
    _zone("head_signature", 207, 167, 56, 28, 10, align="center"),
]


def _standard(has_photo: bool) -> Layout:
    """Sans photo, le nom prend toute la largeur : pas de cadre vide."""
    x, width, align = (105, 165, "left") if has_photo else (30, 237, "center")
    zones = [
        *_COMMON,
        _zone("student_name", x, 97, width, 17, 30, bold=True, align=align),
        _zone("classroom_line", x, 116, width, 10, 16, align=align, color="#5b6472"),
        _zone("mention", x, 130, width, 10, 15, align=align),
    ]
    if has_photo:
        zones.append(_zone("photo", 60, 94, 36, 46, 10))
    return Layout(_WIDTH, _HEIGHT, zones, decorate=_decorate)


def render_honor_rolls(
    contents: list[Content], school_layout: Layout | None, title: str, mark: str = ""
) -> bytes:
    """Une page par élève. `school_layout` vide : document d'EduManage."""
    register_fonts()
    standard = {has_photo: _standard(has_photo) for has_photo in (True, False)}
    size = (school_layout or standard[True]).size
    output = io.BytesIO()
    canvas = Canvas(output, pagesize=size, invariant=1)
    canvas.setTitle(clean(title))
    for content in contents:
        draw_side(canvas, school_layout or standard["photo" in content.images], "front", content)
        if mark:
            watermark(canvas, mark, RED, 110)
        canvas.showPage()
    canvas.save()
    return output.getvalue()
