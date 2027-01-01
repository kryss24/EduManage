"""Reçu de salaire remis à l'enseignant : une feuille A5 paysage, comme le reçu de scolarité."""

from __future__ import annotations

import io
from dataclasses import dataclass

from reportlab.lib.pagesizes import A5, landscape
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Frame, KeepInFrame, Spacer, Table

from .base import (
    BOLD,
    MUTED,
    RED,
    RULING,
    Letterhead,
    clean,
    draw_image,
    handwritten,
    markup,
    paragraph,
)
from .stamp import InkStamp

PAGE = landscape(A5)
MARGIN = 16
_RULED = [
    ("LEFTPADDING", (0, 0), (-1, -1), 0),
    ("RIGHTPADDING", (0, 0), (-1, -1), 0),
    ("VALIGN", (0, 0), (-1, -1), "BOTTOM"),
]
_LINE = ("LINEBELOW", (0, 0), (-1, -1), 0.6, RULING)


@dataclass(frozen=True)
class SalaryReceiptData:
    """Textes déjà mis en forme : date à l'heure de l'école, montant en FCFA."""

    reference: str
    month: str
    teacher_name: str
    amount: str
    amount_in_words: str
    method: str
    paid_on: str
    paid_by: str
    detail: tuple[tuple[str, str], ...] = ()  # (libellé, montant)


def _heading(receipt: SalaryReceiptData, school: Letterhead, width) -> Table:
    left = [
        paragraph(handwritten(school.name), 13, leading=20),
        paragraph(markup(school.city), 7.5, color=MUTED),
        paragraph(markup(school.contact), 7.5, color=MUTED),
    ]
    right = [
        paragraph("Reçu de salaire", 9, BOLD, align=2),
        paragraph(f"N° {markup(receipt.reference)}", 12, BOLD, RED, align=2),
        paragraph(markup(receipt.amount), 16, BOLD, align=2, leading=26),
    ]
    inset = 48 if school.images.get("logo") else 0
    style = [*_RULED, ("VALIGN", (0, 0), (-1, -1), "TOP")]
    return Table([["", left, right]], [inset, width - inset - 200, 200], style=style)


def _line(label: str, value: str, width) -> Table:
    text = f'<font color="{MUTED.hexval()}" size="7.5">{label}</font>  {value}'
    return Table([[paragraph(text, 10.5, leading=17)]], [width], style=[*_RULED, _LINE])


def _detail(receipt: SalaryReceiptData, width) -> list[Table]:
    """Le calcul, sous la somme. Un simple salaire mensuel n'en a pas."""
    return [
        Table(
            [[paragraph(markup(label), 8.5, color=MUTED), paragraph(amount, 8.5, align=2)]],
            [width - 130, 130],
            style=_RULED,
        )
        for label, amount in receipt.detail
    ]


def _signatures(receipt: SalaryReceiptData, school: Letterhead, width) -> Table:
    side = (width - 110) / 2

    def signature(title, name):
        cell = [paragraph(title, 7.5, color=MUTED), Spacer(0, 34), paragraph(name, 8.5, BOLD)]
        return Table([[cell]], [side], style=[*_RULED, _LINE])

    row = [
        signature("Payé par", markup(receipt.paid_by)),
        InkStamp(school.name, school.city, "PAYÉ", cancelled=False),
        signature("Signature de l'enseignant", "\u00a0"),
    ]
    return Table([row], [side, 110, side], style=[*_RULED, ("ALIGN", (1, 0), (1, 0), "CENTER")])


def render_salary_receipt(receipt: SalaryReceiptData, school: Letterhead) -> bytes:
    output = io.BytesIO()
    canvas = Canvas(output, pagesize=PAGE, invariant=1)
    canvas.setTitle(f"Reçu {clean(receipt.reference)}")
    canvas.setAuthor(clean(school.name))
    canvas.setSubject("Reçu de salaire")
    width, height = PAGE[0] - 2 * MARGIN, PAGE[1] - 2 * MARGIN
    canvas.setStrokeColor(RULING)
    canvas.rect(MARGIN, MARGIN, width, height)
    inner = width - 48
    story = [
        _heading(receipt, school, inner),
        Spacer(0, 12),
        _line("Reçu par", handwritten(receipt.teacher_name), inner),
        _line("Salaire du mois de", handwritten(receipt.month), inner),
        _line("La somme de", handwritten(receipt.amount_in_words), inner),
        *_detail(receipt, inner),
        _line("Mode de paiement", f"<b>{markup(receipt.method)}</b>", inner),
        _line("Payé le", f"<b>{markup(receipt.paid_on)}</b>", inner),
        Spacer(0, 16),
        _signatures(receipt, school, inner),
    ]
    frame = Frame(MARGIN, MARGIN, width, height, 24, 14, 24, 14)
    # Contenu réduit au besoin : le reçu tient toujours sur une page.
    frame.addFromList([KeepInFrame(inner, height - 28, story, mode="shrink")], canvas)
    if logo := school.images.get("logo"):
        draw_image(canvas, logo, MARGIN + 24, PAGE[1] - MARGIN - 60, 42, 42)
    canvas.showPage()
    canvas.save()
    return output.getvalue()
