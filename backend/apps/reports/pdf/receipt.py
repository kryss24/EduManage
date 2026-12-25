"""Reçu de scolarité : une feuille de carnet à souche, en A5 paysage.

Même mise en page que l'écran (`ReceiptSheet.tsx`) : la souche reste à l'école,
la partie droite est remise à la famille.
"""

from __future__ import annotations

import io
from dataclasses import dataclass

from reportlab.lib.pagesizes import A5, landscape
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Frame, KeepInFrame, Spacer, Table

from .base import (
    BOLD,
    DANGER,
    INK,
    MUTED,
    RED,
    RULING,
    Letterhead,
    clean,
    draw_image,
    handwritten,
    markup,
    paragraph,
    watermark,
)
from .stamp import InkStamp

PAGE = landscape(A5)
MARGIN, STUB_WIDTH = 16, 128
_TIGHT = [
    ("LEFTPADDING", (0, 0), (-1, -1), 0),
    ("RIGHTPADDING", (0, 0), (-1, -1), 0),
    ("TOPPADDING", (0, 0), (-1, -1), 1),
    ("BOTTOMPADDING", (0, 0), (-1, -1), 1.5),
    ("VALIGN", (0, 0), (-1, -1), "BOTTOM"),
]


@dataclass(frozen=True)
class ReceiptData:
    """Textes déjà mis en forme : dates à l'heure de l'école, montants en FCFA."""

    number: str
    integrity_code: str
    year_label: str
    paid_on: str
    paid_time: str
    student_name: str
    matricule: str
    classroom: str
    installment: str
    amount: str
    amount_in_words: str
    method: str
    cashier: str
    note: str = ""
    footer: str = ""
    cancelled_on: str = ""  # vide : paiement valide
    cancelled_by: str = ""
    cancel_reason: str = ""


def _table(row: list, widths: list, style: list) -> Table:
    """À gauche : une feuille réduite pour tenir sur la page reste alignée."""
    return Table([row], widths, style=style, hAlign="LEFT")


def _amount(receipt: ReceiptData) -> str:
    amount = markup(receipt.amount)
    return f"<strike>{amount}</strike>" if receipt.cancelled_on else amount


def _line(width, *cells) -> Table:
    """Mentions complétées sur une ligne d'écriture : `(libellé, valeur, part)`."""
    row = [
        paragraph(
            f'<font color="{MUTED.hexval()}" size="7">{markup(label)}</font>  {value}',
            9.5,
            leading=16,
        )
        for label, value, _ in cells
    ]
    widths = [width * share for *_, share in cells]
    return _table(row, widths, [*_TIGHT, ("LINEBELOW", (0, 0), (-1, -1), 0.6, RULING)])


def _bold(text) -> str:
    return f"<b>{markup(text)}</b>"


def _stub(receipt: ReceiptData, width) -> list:
    rows = [
        ("N°", markup(receipt.number)),
        ("Date", markup(receipt.paid_on)),
        ("Élève", markup(receipt.student_name)),
        ("Classe", markup(receipt.classroom)),
        ("Motif", markup(receipt.installment)),
        ("Montant", _amount(receipt)),
        ("Caissier", markup(receipt.cashier)),
    ]
    story = [paragraph("Souche", 10, BOLD), Spacer(0, 8)]
    for label, value in rows:
        cell = [paragraph(label, 6.5, color=MUTED), paragraph(value, 8, BOLD)]
        style = [*_TIGHT, ("LINEBELOW", (0, 0), (-1, -1), 0.5, RULING)]
        story += [_table([cell], [width], style), Spacer(0, 9)]
    return story


def _heading(receipt: ReceiptData, school: Letterhead, width) -> list:
    place = f"{markup(school.city)} · Année scolaire {markup(receipt.year_label)}"
    left = [
        paragraph(handwritten(school.name), 13, leading=20),
        paragraph(place, 7.5, color=MUTED),
        paragraph(markup(school.contact), 7.5, color=MUTED),
    ]
    right = [
        paragraph("Reçu de scolarité", 9, BOLD, align=2),
        paragraph(f"N° {markup(receipt.number)}", 12, BOLD, RED, align=2),
    ]
    inset = 48 if school.images.get("logo") else 0
    box = Table(
        [[paragraph(_amount(receipt), 16, BOLD, DANGER if receipt.cancelled_on else INK, 1)]],
        [170],
        style=[
            ("BOX", (0, 0), (-1, -1), 1.2, INK, None, None, None, 2, 2),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ],
    )
    columns = [inset, width - inset - 150, 150]
    style = [*_TIGHT, ("VALIGN", (0, 0), (-1, -1), "TOP")]
    framed = _table(["", box], [width - 178, 178], _TIGHT)
    return [_table(["", left, right], columns, style), Spacer(0, 6), framed, Spacer(0, 8)]


def _cancellation(receipt: ReceiptData, width) -> list:
    if not receipt.cancelled_on:
        return []
    title = f"Paiement annulé le {receipt.cancelled_on} par {receipt.cancelled_by or '—'}"
    cell = [
        paragraph(markup(title), 8.5, BOLD, DANGER),
        paragraph(f"Motif : {markup(receipt.cancel_reason)}", 8.5, color=DANGER),
    ]
    style = [("LINEBEFORE", (0, 0), (0, -1), 3, DANGER), ("TOPPADDING", (0, 0), (-1, -1), 0)]
    return [_table([cell], [width], style), Spacer(0, 5)]


def _details(receipt: ReceiptData, width) -> list:
    lines = [
        _line(width, ("Reçu de la famille de l'élève", handwritten(receipt.student_name), 1)),
        _line(
            width,
            ("Matricule", _bold(receipt.matricule), 0.62),
            ("Classe", _bold(receipt.classroom), 0.38),
        ),
        _line(
            width,
            ("Arrêté le présent reçu à la somme de", handwritten(receipt.amount_in_words), 1),
        ),
        _line(width, ("Pour", handwritten(f"Frais de scolarité, {receipt.installment}"), 1)),
        _line(
            width,
            ("Mode de règlement", _bold(receipt.method), 0.5),
            ("Le", _bold(f"{receipt.paid_on} à {receipt.paid_time}"), 0.5),
        ),
    ]
    if receipt.note:
        lines.append(_line(width, ("Observations", markup(receipt.note), 1)))
    return lines


def _signatures(receipt: ReceiptData, school: Letterhead, width) -> list:
    stamp = InkStamp(
        school.name,
        school.city,
        "ANNULÉ" if receipt.cancelled_on else "PAYÉ",
        cancelled=bool(receipt.cancelled_on),
    )
    side = (width - 110) / 2
    line = ("LINEBELOW", (0, 0), (-1, -1), 0.6, RULING)

    def signature(title, name):
        cell = [paragraph(title, 7.5, color=MUTED), Spacer(0, 32), paragraph(name, 8.5, BOLD)]
        return _table([cell], [side], [*_TIGHT, line])

    row = [signature("Le caissier", markup(receipt.cashier)), stamp]
    row.append(signature("Signature du parent", "\u00a0"))
    style = [*_TIGHT, ("ALIGN", (1, 0), (1, 0), "CENTER")]
    notice = (
        "Ce reçu est annulé : il ne fait plus foi du versement indiqué ci-dessus."
        if receipt.cancelled_on
        else "Reçu à conserver. Il fait foi du versement indiqué ci-dessus."
    )
    return [
        Spacer(0, 12),
        paragraph(f"Fait à {markup(school.city)}, le {receipt.paid_on}", 7.5, color=MUTED),
        _table(row, [side, 110, side], style),
        Spacer(0, 8),
        paragraph(f"{notice} {markup(receipt.footer)}", 7, color=MUTED),
        paragraph(f"Code de vérification : <b>{receipt.integrity_code}</b>", 7),
    ]


def _place(canvas, story: list, x, width) -> None:
    """Contenu réduit au besoin : le reçu tient toujours sur une page."""
    height = PAGE[1] - 2 * MARGIN
    frame = Frame(x, MARGIN, width, height, 12, 10, 12, 10)
    frame.addFromList([KeepInFrame(width - 24, height - 20, story, mode="shrink")], canvas)


def _sheet(canvas) -> None:
    """Bord de la feuille et trous de la souche."""
    width, height = PAGE
    fold = MARGIN + STUB_WIDTH
    canvas.setStrokeColor(RULING)
    canvas.setLineWidth(0.8)
    canvas.rect(MARGIN, MARGIN, width - 2 * MARGIN, height - 2 * MARGIN)
    canvas.setDash(3, 3)
    canvas.line(fold, MARGIN, fold, height - MARGIN)
    canvas.setDash()


def render_receipt(receipt: ReceiptData, school: Letterhead) -> bytes:
    output = io.BytesIO()
    canvas = Canvas(output, pagesize=PAGE, invariant=1)
    canvas.setTitle(f"Reçu {receipt.number}")
    canvas.setAuthor(clean(school.name))
    canvas.setSubject("Reçu de scolarité")
    _sheet(canvas)
    _place(canvas, _stub(receipt, STUB_WIDTH - 24), MARGIN, STUB_WIDTH)
    left, width = MARGIN + STUB_WIDTH, PAGE[0] - 2 * MARGIN - STUB_WIDTH
    inner = width - 24
    story = [
        *_heading(receipt, school, inner),
        *_cancellation(receipt, inner),
        *_details(receipt, inner),
        *_signatures(receipt, school, inner),
    ]
    _place(canvas, story, left, width)
    if logo := school.images.get("logo"):
        draw_image(canvas, logo, left + 12, PAGE[1] - MARGIN - 54, 42, 42)
    if receipt.cancelled_on:
        watermark(canvas, "ANNULÉ", DANGER, 100)
    canvas.showPage()
    canvas.save()
    return output.getvalue()
