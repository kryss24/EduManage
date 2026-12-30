"""Bulletin écrit sur le document de l'école."""

from __future__ import annotations

import io

from reportlab.pdfgen.canvas import Canvas

from apps.attendance.summary import hours_label

from .base import RED, Letterhead, clean, register_fonts, watermark
from .report_card import ReportCardData, SubjectLine, number, rank_label
from .zones import Content, Layout, draw_side

TITLES = {
    "subject": "Matière",
    "teacher": "Enseignant",
    "value": "Note",
    "coefficient": "Coef.",
    "points": "Points",
    "class_average": "Moy. classe",
    "appreciation": "Appréciation",
}


def _row(line: SubjectLine) -> dict[str, str]:
    points = None if line.value is None else line.value * line.coefficient
    return {
        "subject": line.subject,
        "teacher": line.teacher,
        "value": number(line.value),
        "coefficient": str(line.coefficient),
        "points": number(points),
        "class_average": number(line.class_average),
        "appreciation": line.appreciation or "—",
    }


def _content(card: ReportCardData, school: Letterhead) -> Content:
    images = {"logo": school.images.get("logo"), "photo": card.photo}
    texts = {
        "student_name": card.student_name,
        "matricule": card.matricule,
        "classroom": card.classroom,
        "average": f"{number(card.average)} / 20",
        "rank": rank_label(card.rank, card.class_size),
        "appreciation": card.appreciation or "—",
        "school_name": school.name,
        "year": card.year_label,
        "period": f"Trimestre {card.trimester}, séquence {card.sequence}",
        # Le nom seulement : la signature de l'enseignant n'est pas enregistrée.
        "teacher_signature": ", ".join(dict.fromkeys(line.teacher for line in card.lines)),
    }
    if card.attendance:
        totals = card.attendance
        texts["absence_hours"] = hours_label(totals.absent_minutes)
        texts["unjustified_hours"] = hours_label(totals.unjustified_minutes)
        texts["late_count"] = str(totals.late_count)
    if not card.is_preview:
        images |= {kind: school.images.get(kind) for kind in ("signature", "stamp")}
        texts["head_name"] = school.head_name
    return Content(texts, {k: v for k, v in images.items() if v}, [_row(x) for x in card.lines])


def render_school_report_card(
    card: ReportCardData, school: Letterhead, layout: Layout, mark: str = ""
) -> bytes:
    """`mark` : filigrane, « APERÇU » par défaut tant que rien n'est publié."""
    register_fonts()
    output = io.BytesIO()
    canvas = Canvas(output, pagesize=layout.size, invariant=1)
    canvas.setTitle(clean(f"Bulletin {card.matricule} – séquence {card.sequence}"))
    canvas.setAuthor(clean(school.name))
    draw_side(canvas, layout, "front", _content(card, school), TITLES)
    if mark or card.is_preview:
        watermark(canvas, mark or "APERÇU", RED, 110)
    canvas.showPage()
    canvas.save()
    return output.getvalue()
