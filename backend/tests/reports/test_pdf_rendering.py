"""Rendu des PDF sans base de données : textes, caractères spéciaux, temps."""

import time
from dataclasses import replace
from decimal import Decimal

import pytest

from apps.core.files import safe_name
from apps.reports.pdf.base import BOLD, SCRIPT, Letterhead, clean, handwritten
from apps.reports.pdf.receipt import ReceiptData, render_receipt
from apps.reports.pdf.report_card import (
    ReportCardData,
    SubjectLine,
    number,
    rank_label,
    render_report_card,
)

from .document_helpers import text_of

SCHOOL = Letterhead("École du Lac", "Douala", "Rue 12", "699001122", "Jeanne Mbarga", "Directrice")
RECEIPT = ReceiptData(
    number="EDU-2026-000001",
    integrity_code="ABCD-EFGH-IJKL-MNOP",
    year_label="2026-2027",
    paid_on="25/12/2026",
    paid_time="10:05",
    student_name="Aïcha Ngo",
    matricule="MAT-1",
    classroom="CP1",
    installment="Tranche 1",
    amount="125\u00a0500\u00a0FCFA",
    amount_in_words="cent vingt-cinq mille cinq cents francs CFA",
    method="Espèces",
    cashier="Paul B",
)
CARD = ReportCardData(
    student_name="Aïcha Ngo",
    matricule="MAT-1",
    classroom="CP1",
    year_label="2026-2027",
    sequence=1,
    trimester=1,
    lines=[
        SubjectLine(f"Matière {i}", "Marie Essomba", 2, Decimal("12.5"), Decimal("11"))
        for i in range(20)
    ],
    average=Decimal("12.50"),
    class_average=Decimal("11.00"),
    rank=1,
    class_size=45,
    appreciation="Bien",
    pass_threshold=Decimal("10"),
    published_on="25/12/2026",
)


@pytest.mark.parametrize(
    ("text", "shown"),
    [
        ("  Anne\n\tMarie ", "Anne Marie"),
        ("Zo\u0065\u0301", "Zoé"),  # accent séparé de sa lettre
        ("A\x00B\x1b\u202eC\u200b", "ABC"),  # contrôle, sens d'écriture, invisible
        ("125\u00a0500", "125\u00a0500"),
    ],
)
def test_clean(text, shown):
    assert clean(text) == shown


def test_the_script_font_is_replaced_when_it_lacks_a_letter():
    assert SCRIPT in handwritten("Aïcha Œuvrard")
    assert BOLD in handwritten("Ngɔ")


@pytest.mark.parametrize(
    "name",
    [
        "O'Neil & <b>Fils</b>",
        '<img src="file:///etc/passwd"/>',
        "Ɛlɔdie Ŋgɔ",
        "Zoé-Aïcha Œuvrard",
        "</para></font>",
        "%s {0} \\u0041",
    ],
)
def test_special_characters_are_printed_as_they_are(name):
    receipt = text_of(render_receipt(replace(RECEIPT, student_name=name), SCHOOL))
    card = text_of(render_report_card(replace(CARD, student_name=name), SCHOOL))
    assert name in receipt
    assert name in card


def test_very_long_texts_stay_on_one_receipt_page():
    long = replace(
        RECEIPT,
        student_name="Très-Long-Prénom " * 18,
        note="observation " * 41,
        footer="mention " * 25,
        cancelled_on="26/12/2026",
        cancelled_by="Prénom " * 40,
        cancel_reason="motif " * 83,
    )
    text = text_of(render_receipt(long, SCHOOL))
    assert text.count("ABCD-EFGH-IJKL-MNOP") == 1
    assert text.count("motif") == 83
    text_of(render_receipt(replace(RECEIPT, student_name="A" * 300), SCHOOL))


def test_many_subjects_continue_on_a_second_page():
    lines = [replace(CARD.lines[0], subject=f"Matière {i}") for i in range(60)]
    text = text_of(render_report_card(replace(CARD, lines=lines), SCHOOL))
    assert "Page 2" in text and "Matière 59" in text
    assert text.count("Enseignant") >= 2  # titres répétés


def test_marks_and_ranks_are_written_in_french():
    assert [number(Decimal("12.5")), number(None)] == ["12,50", "—"]
    assert [rank_label(1, 45), rank_label(2, 45), rank_label(None, 45)] == [
        "1er sur 45",
        "2e sur 45",
        "—",
    ]


@pytest.mark.parametrize(
    ("text", "name"),
    [
        ("CP1", "CP1"),
        ("CM2 – Été", "CM2-Ete"),
        ("../../etc/passwd", "etc-passwd"),
        ('a"\r\nSet-Cookie: x', "a-Set-Cookie-x"),
        ("…", "document"),
        ("x" * 200, "x" * 60),
    ],
)
def test_file_names_are_safe(text, name):
    assert safe_name(text) == name


def _best_time(render):
    """Meilleure de trois mesures : une machine occupée ne fait pas échouer le test."""
    times = []
    for _ in range(3):
        start = time.perf_counter()
        render()
        times.append(time.perf_counter() - start)
    return min(times)


def test_generation_time():
    """Limites du cahier des charges ; mesuré : environ 0,05 s."""
    assert len(CARD.lines) == 20
    assert _best_time(lambda: render_report_card(CARD, SCHOOL)) < 5
    assert _best_time(lambda: render_receipt(RECEIPT, SCHOOL)) < 1
