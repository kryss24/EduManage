"""Placement des textes, sans base de données."""

import io
from dataclasses import replace

import pytest
from pypdf import PdfReader

from apps.reports.pdf.base import REGULAR, register_fonts
from apps.reports.pdf.school_report_card import render_school_report_card
from apps.reports.pdf.student_card import STANDARD_CARD, SheetOptions, render_cards
from apps.reports.pdf.zones import Content, Layout, fit

from .document_helpers import text_of
from .test_pdf_rendering import CARD, SCHOOL

STYLE = {"side": "front", "size": 12, "bold": False, "align": "left", "color": "#032b61"}


def zone(key, x=20, y=30, width=80, height=8, **more):
    return {**STYLE, "key": key, "x": x, "y": y, "width": width, "height": height, **more}


def positions(data, number=0):
    """`{texte: (x, y)}` en millimètres depuis le coin en haut à gauche."""
    found = {}
    page = PdfReader(io.BytesIO(data)).pages[number]

    def visit(text, cm, tm, *_):
        if text.strip():
            x, y = tm[4] * cm[0] + cm[4], tm[5] * cm[3] + cm[5]
            found[text.strip()] = (x / 72 * 25.4, 297 - y / 72 * 25.4)

    page.extract_text(visitor_text=visit)
    return found


def test_a_text_is_written_where_the_school_put_it():
    layout = Layout(210, 297, [zone("student_name", x=33, y=71)])
    x, y = positions(render_school_report_card(CARD, SCHOOL, layout))["Aïcha Ngo"]
    assert x == pytest.approx(33, abs=0.1) and 71 < y < 79


def test_a_long_text_shrinks_before_being_cut():
    register_fonts()
    assert fit("Ngo", REGULAR, 12, 200) == ("Ngo", 12)
    text, size = fit("Mbarga Essomba Jean-Paul", REGULAR, 12, 100)
    assert text == "Mbarga Essomba Jean-Paul" and 4 < size < 12
    text, size = fit("x" * 400, REGULAR, 12, 100)
    assert text.endswith("…") and size == 4


@pytest.mark.parametrize("header", [True, False])
def test_many_subjects_stay_in_the_frame(header):
    columns = [{"key": key, "width": 40} for key in ("subject", "points")]
    table = zone("marks", y=50, height=60, columns=columns, header=header)
    layout = Layout(210, 297, [{**table, "borders": True, "row_height": 7}])
    data = render_school_report_card(CARD, SCHOOL, layout)
    places = positions(data)
    assert ("Matière" in places) is header
    assert all(50 <= y <= 110 for text, (_, y) in places.items() if text.startswith("Matière"))
    assert "Matière 19" in text_of(data) and "25,00" in text_of(data)


def test_the_same_data_gives_the_same_bytes():
    layout = Layout(210, 297, [zone("student_name"), zone("head_signature", y=200, height=30)])
    assert render_school_report_card(CARD, SCHOOL, layout) == render_school_report_card(
        CARD, SCHOOL, layout
    )
    assert "Jeanne Mbarga" in text_of(render_school_report_card(CARD, SCHOOL, layout))
    draft = replace(CARD, published_on="")
    assert "Jeanne Mbarga" not in text_of(render_school_report_card(draft, SCHOOL, layout))


def test_a_back_is_printed_behind_its_front():
    """La feuille se retourne sur son grand côté : la première carte passe à droite."""
    layout = Layout(85.6, 54, [zone("matricule", 2, 2, 40), zone("year", 2, 2, 40, side="back")])
    contents = [Content({"matricule": f"M{i}", "year": f"A{i}"}) for i in range(3)]
    data = render_cards(layout, contents, SheetOptions(both_sides=True))
    front, back = positions(data), positions(data, 1)
    assert front["M0"][0] == back["A1"][0] < front["M1"][0] == back["A0"][0]
    assert front["M0"][1] == back["A0"][1] < front["M2"][1] == back["A2"][1]
    assert front["M2"][0] == front["M0"][0] and back["A2"][0] == back["A0"][0]


def test_an_upright_card_lies_on_the_sheet():
    layout = Layout(54, 85.6, [zone("matricule", 2, 2, 40)])
    contents = [Content({"matricule": f"M{i}"}) for i in range(10)]
    pages = PdfReader(io.BytesIO(render_cards(layout, contents, SheetOptions()))).pages
    assert len(pages) == 1
    text = "".join(pages[0].extract_text().split())
    assert all(f"M{i}" in text for i in range(10))
    assert len(render_cards(STANDARD_CARD, contents, SheetOptions(per_page=8))) > 0


def test_the_qr_is_drawn_only_when_the_pupil_has_a_card():
    def printed(code):
        return render_cards(
            STANDARD_CARD, [Content({"student_name": "Aïcha Ngo", "qr_code": code})], SheetOptions()
        )

    without, with_qr = printed(""), printed("0" * 32)
    assert with_qr == printed("0" * 32)
    assert with_qr != without
