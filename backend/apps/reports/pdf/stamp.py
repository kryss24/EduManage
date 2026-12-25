"""Coup de tampon encreur, dessiné comme celui de l'écran."""

from __future__ import annotations

import math
import re

from reportlab.lib.colors import HexColor, white
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.platypus import Flowable

from .base import BOLD, clean, register_fonts

BLUE, CANCELLED = HexColor("#27469b"), HexColor("#b91c1c")


def _arc_text(canvas, text: str, radius: float, size: float, top: bool) -> None:
    """Texte centré sur un demi-cercle, lisible de gauche à droite."""
    canvas.setFont(BOLD, size)
    turn = -1 if top else 1
    angle = -turn * stringWidth(text, BOLD, size) / radius / 2
    for char in text:
        half = stringWidth(char, BOLD, size) / radius / 2
        angle += turn * half
        canvas.saveState()
        canvas.rotate(math.degrees(angle))
        canvas.drawCentredString(0, radius if top else -radius, char)
        canvas.restoreState()
        angle += turn * half


class InkStamp(Flowable):
    """`word` : « PAYÉ » ou « ANNULÉ »."""

    def __init__(self, school_name: str, city: str, word: str, cancelled: bool, side=86):
        super().__init__()
        register_fonts()
        self.name = re.sub(r"^\[DEMO\]\s*", "", clean(school_name), flags=re.IGNORECASE).upper()
        self.city = f"· {clean(city).upper()} ·"
        self.word = word
        self.ink = CANCELLED if cancelled else BLUE
        self.width = self.height = side

    def wrap(self, *_available):
        return self.width, self.height

    def draw(self):
        canvas = self.canv
        canvas.translate(self.width / 2, self.height / 2)
        canvas.scale(self.width / 120, self.height / 120)
        canvas.rotate(12)
        canvas.setFillColor(self.ink, alpha=0.85)
        canvas.setStrokeColor(self.ink, alpha=0.85)
        canvas.setLineWidth(2.5)
        canvas.circle(0, 0, 57)
        canvas.setLineWidth(1)
        canvas.circle(0, 0, 37)
        # La taille s'adapte pour que les noms longs tiennent sur le demi-cercle.
        for text, radius, top in ((self.name, 43, True), (self.city, 50, False)):
            widest = stringWidth(text, BOLD, 10) or 1
            _arc_text(canvas, text, radius, min(10, 10 * radius * 2.8 / widest), top)
        canvas.setLineWidth(2)
        canvas.setFillColor(white)
        canvas.rect(-38, -13, 76, 26, fill=1)
        canvas.setFillColor(self.ink)
        canvas.setFont(BOLD, 16)
        canvas.drawCentredString(0, -6, self.word)
