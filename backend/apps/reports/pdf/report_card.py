"""Bulletin de notes d'un élève pour une séquence, en A4."""

from __future__ import annotations

import io
from dataclasses import dataclass
from decimal import Decimal

from reportlab.lib.pagesizes import A4
from reportlab.platypus import (
    BaseDocTemplate,
    Flowable,
    Frame,
    KeepTogether,
    PageTemplate,
    Spacer,
    Table,
)

from apps.attendance.summary import AttendanceTotals, hours_label

from .base import (
    BOLD,
    INK,
    MUTED,
    PALE,
    RED,
    REGULAR,
    RULING,
    Letterhead,
    clean,
    draw_image,
    handwritten,
    markup,
    paragraph,
    watermark,
)

MARGIN = 42
WIDTH = A4[0] - 2 * MARGIN
_MARK_COLUMNS = [WIDTH * share for share in (0.3, 0.26, 0.1, 0.1, 0.11, 0.13)]


@dataclass(frozen=True)
class SubjectLine:
    subject: str
    teacher: str
    coefficient: int
    value: Decimal | None
    class_average: Decimal | None
    appreciation: str = ""


@dataclass(frozen=True)
class ReportCardData:
    student_name: str
    matricule: str
    classroom: str
    year_label: str
    sequence: int
    trimester: int
    lines: list[SubjectLine]
    average: Decimal | None
    class_average: Decimal | None
    rank: int | None
    class_size: int
    appreciation: str | None
    pass_threshold: Decimal
    published_on: str = ""  # vide : aperçu, sans signature ni cachet
    photo: bytes | None = None
    attendance: AttendanceTotals | None = None  # vide : aucun appel sur la période

    @property
    def is_preview(self) -> bool:
        return not self.published_on


def number(value: Decimal | None) -> str:
    return "—" if value is None else f"{value:.2f}".replace(".", ",")


def rank_label(rank: int | None, size: int) -> str:
    if rank is None:
        return "—"
    return f"{rank}{'er' if rank == 1 else 'e'} sur {size}"


class _Picture(Flowable):
    """Logo ou photo, sans déformation."""

    def __init__(self, data: bytes, width=54, height=54):
        super().__init__()
        self.data, self.width, self.height = data, width, height

    def draw(self):
        draw_image(self.canv, self.data, 0, 0, self.width, self.height)


class _Signature(Flowable):
    """Signature du responsable, puis cachet posé en partie par-dessus."""

    def __init__(self, images: dict[str, bytes], width=200, height=78):
        super().__init__()
        self.images, self.width, self.height = images, width, height

    def draw(self):
        if signature := self.images.get("signature"):
            draw_image(self.canv, signature, 0, 8, 130, 60, over_text=True)
        if stamp := self.images.get("stamp"):
            draw_image(self.canv, stamp, 95, 0, 78, 78, over_text=True)


def _header(card: ReportCardData, school: Letterhead) -> Table:
    logo = school.images.get("logo")
    left = [
        paragraph(handwritten(school.name), 15, leading=24),
        paragraph(markup(school.city), 8.5, color=MUTED),
        paragraph(markup(school.contact), 8.5, color=MUTED),
    ]
    right = [
        paragraph("Bulletin de notes", 13, BOLD, align=2),
        paragraph(f"Séquence {card.sequence}", 13, BOLD, RED, align=2),
        paragraph(f"Trimestre {card.trimester}", 8.5, color=MUTED, align=2),
        paragraph(f"Année scolaire {markup(card.year_label)}", 8.5, color=MUTED, align=2),
    ]
    inset = 66 if logo else 0
    columns = [inset, WIDTH - inset - 170, 170]
    style = [
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
        ("LINEBELOW", (0, 0), (-1, -1), 1.2, INK),
    ]
    return Table([[_Picture(logo) if logo else "", left, right]], columns, style=style)


def _pairs(cells, widths, total=WIDTH) -> Table:
    """Libellés au-dessus de leur valeur, dans un cadre."""
    row = [[paragraph(label, 7.5, color=MUTED), value] for label, value in cells]
    style = [
        ("BOX", (0, 0), (-1, -1), 0.8, RULING),
        ("LINEAFTER", (0, 0), (-2, -1), 0.5, RULING),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ]
    return Table([row], [total * share for share in widths], style=style)


def _marks(card: ReportCardData) -> Table:
    titles = ["Matière", "Enseignant", "Note /20", "Coef.", "Points", "Moy. classe"]
    rows = [[paragraph(title, 8, BOLD, align=int(i > 1)) for i, title in enumerate(titles)]]
    points, weight = Decimal(0), 0
    for line in card.lines:
        weighted = None if line.value is None else line.value * line.coefficient
        if weighted is not None:
            points += weighted
            weight += line.coefficient
        rows.append(
            [
                paragraph(markup(line.subject), 9, BOLD),
                paragraph(markup(line.teacher), 7.5, color=MUTED),
                paragraph(number(line.value), 9.5, BOLD, align=1),
                paragraph(str(line.coefficient), 9, align=1),
                paragraph(number(weighted), 9, align=1),
                paragraph(number(line.class_average), 9, color=MUTED, align=1),
            ]
        )
    totals = ["Total", "", "", str(weight), number(points if weight else None), ""]
    rows.append([paragraph(text, 9, BOLD, align=int(i > 1)) for i, text in enumerate(totals)])
    style = [
        ("GRID", (0, 0), (-1, -1), 0.5, RULING),
        ("BOX", (0, 0), (-1, -1), 1, INK),
        ("BACKGROUND", (0, 0), (-1, 0), PALE),
        ("BACKGROUND", (0, -1), (-1, -1), PALE),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 2),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]
    return Table(rows, _MARK_COLUMNS, style=style, repeatRows=1)


def _summary(card: ReportCardData) -> Table:
    return _pairs(
        [
            ("Moyenne de l'élève", paragraph(f"{number(card.average)} / 20", 13, BOLD, RED)),
            ("Moyenne de la classe", paragraph(f"{number(card.class_average)} / 20", 11, BOLD)),
            ("Rang", paragraph(rank_label(card.rank, card.class_size), 11, BOLD)),
            ("Appréciation", paragraph(handwritten(card.appreciation or "—"), 11)),
        ],
        (0.25, 0.25, 0.2, 0.3),
    )


def _attendance(totals: AttendanceTotals) -> Table:
    return _pairs(
        [
            ("Heures d'absence", paragraph(hours_label(totals.absent_minutes), 11, BOLD)),
            ("Dont non justifiées", paragraph(hours_label(totals.unjustified_minutes), 11, BOLD)),
            ("Retards", paragraph(str(totals.late_count), 11, BOLD)),
        ],
        (0.35, 0.35, 0.3),
    )


def _signatures(card: ReportCardData, school: Letterhead) -> Table:
    if card.is_preview:
        place = "Aperçu : résultats provisoires, sans valeur officielle"
    else:
        place = f"Fait à {school.city}, le {card.published_on}"
    right = [
        paragraph(markup(place), 8.5, color=MUTED),
        paragraph(markup(school.head_title or "Le responsable"), 9, BOLD),
        _Signature({} if card.is_preview else school.images),
        paragraph(markup(school.head_name), 9, BOLD),
    ]
    left = [
        paragraph(f"Note de passage : {number(card.pass_threshold)} / 20", 8.5, color=MUTED),
        paragraph("Signature du parent", 9, BOLD),
    ]
    style = [("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (0, -1), 0)]
    return Table([[left, right]], [WIDTH * 0.55, WIDTH * 0.45], style=style)


def _pupil(card: ReportCardData) -> Table:
    """L'élève, avec sa photo à droite si l'école en a une."""
    cells = [
        ("Élève", paragraph(handwritten(card.student_name), 12, leading=19)),
        ("Matricule", paragraph(markup(card.matricule), 10, BOLD)),
        ("Classe", paragraph(markup(card.classroom), 10, BOLD)),
        ("Effectif", paragraph(str(card.class_size), 10, BOLD)),
    ]
    widths = (0.44, 0.24, 0.2, 0.12)
    if not card.photo:
        return _pairs(cells, widths)
    beside = 62
    style = [
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("ALIGN", (1, 0), (1, 0), "RIGHT"),
    ]
    row = [_pairs(cells, widths, WIDTH - beside), _Picture(card.photo, 52, 66)]
    return Table([row], [WIDTH - beside, beside], style=style)


def _story(card: ReportCardData, school: Letterhead) -> list:
    attendance = [Spacer(0, 6), _attendance(card.attendance)] if card.attendance else []
    return [
        _header(card, school),
        Spacer(0, 12),
        _pupil(card),
        Spacer(0, 12),
        _marks(card),
        Spacer(0, 12),
        KeepTogether([_summary(card), *attendance, Spacer(0, 14), _signatures(card, school)]),
    ]


def render_report_card(card: ReportCardData, school: Letterhead) -> bytes:
    """Deux appels avec les mêmes données donnent exactement les mêmes octets."""

    def finish_page(canvas, doc):
        canvas.setFont(REGULAR, 7)
        canvas.setFillColor(MUTED)
        canvas.drawString(MARGIN, 24, clean(f"{card.student_name} · {card.matricule}"))
        canvas.drawRightString(A4[0] - MARGIN, 24, f"Page {doc.page}")
        if card.is_preview:
            watermark(canvas, "APERÇU", RED, 130)

    output = io.BytesIO()
    document = BaseDocTemplate(
        output,
        pagesize=A4,
        invariant=1,
        title=clean(f"Bulletin {card.matricule} – séquence {card.sequence}"),
        author=clean(school.name),
        subject="Aperçu du bulletin" if card.is_preview else "Bulletin de notes",
    )
    frame = Frame(MARGIN, 36, WIDTH, A4[1] - 36 - 34, 0, 0, 0, 0)
    document.addPageTemplates(PageTemplate(frames=[frame], onPageEnd=finish_page))
    document.build(_story(card, school))
    return output.getvalue()
