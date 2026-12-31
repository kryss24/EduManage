"""Exemple d'un modèle avec un élève fictif, avant de le mettre en service."""

from __future__ import annotations

import datetime
import io
from decimal import Decimal
from types import SimpleNamespace

from PIL import Image, ImageDraw

from apps.attendance.summary import AttendanceTotals
from apps.grades.models import HonorPeriod

from .cards import card_content
from .documents import get_letterhead
from .honor_rolls import HonoredPupil, honor_content
from .models import DocumentTemplate
from .pdf.honor_roll import render_honor_rolls
from .pdf.report_card import ReportCardData, SubjectLine
from .pdf.school_report_card import render_school_report_card
from .pdf.student_card import render_card_example
from .templates import layout_of

_YEAR = "2026-2027"
_SUBJECTS = [
    ("Mathématiques", 4, "15.50", "Bien"),
    ("Français", 4, "13.00", "Assez bien"),
    ("Anglais", 3, "16.25", "Très bien"),
    ("Sciences", 2, "12.75", "Assez bien"),
    ("Histoire et géographie", 2, "11.50", "Passable"),
    ("Éducation civique", 1, "17.00", "Très bien"),
]


def _portrait() -> bytes:
    """Silhouette : aucune vraie photo n'est utilisée."""
    image = Image.new("RGB", (240, 300), "#eef3fa")
    pen = ImageDraw.Draw(image)
    pen.ellipse((75, 55, 165, 160), fill="#a9b8cf")
    pen.ellipse((25, 185, 215, 420), fill="#a9b8cf")
    output = io.BytesIO()
    image.save(output, "PNG")
    return output.getvalue()


def _report_card() -> ReportCardData:
    return ReportCardData(
        student_name="Awa EXEMPLE",
        matricule="EX-2026-0001",
        classroom="CM2 A",
        year_label=_YEAR,
        sequence=1,
        trimester=1,
        lines=[
            SubjectLine(name, "M. Exemple", weight, Decimal(value), Decimal("12.40"), comment)
            for name, weight, value, comment in _SUBJECTS
        ],
        average=Decimal("14.42"),
        class_average=Decimal("12.40"),
        rank=2,
        class_size=30,
        appreciation="Bien",
        pass_threshold=Decimal(10),
        published_on="15/12/2026",
        photo=_portrait(),
        attendance=AttendanceTotals(300, 120, 1),
    )


def _honored() -> HonoredPupil:
    return HonoredPupil(
        name="Awa EXEMPLE",
        matricule="EX-2026-0001",
        classroom="CM2 A",
        year=_YEAR,
        average=Decimal("16.40"),
        rank=2,
        class_size=30,
        period=HonorPeriod.T1,
        teachers="M. Exemple",
        issued_on="15/12/2026",
        photo=_portrait(),
    )


def example_pdf(template: DocumentTemplate) -> bytes:
    """Zones du brouillon, telles qu'enregistrées."""
    layout = layout_of(template, template.zones)
    school = get_letterhead(template.school)
    if template.kind == DocumentTemplate.Kind.REPORT_CARD:
        return render_school_report_card(_report_card(), school, layout, mark="EXEMPLE")
    if template.kind == DocumentTemplate.Kind.HONOR_ROLL:
        content = honor_content(_honored(), school)
        return render_honor_rolls([content], layout, "Exemple", mark="EXEMPLE")
    student = SimpleNamespace(
        first_name="Awa",
        last_name="EXEMPLE",
        matricule="EX-2026-0001",
        birth_date=datetime.date(2016, 3, 14),
    )
    content = card_content(student, "CM2 A", _YEAR, school, _portrait(), "0" * 32)
    return render_card_example(layout, content, list(layout.backgrounds))
