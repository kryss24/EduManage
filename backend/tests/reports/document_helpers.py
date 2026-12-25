"""Lecture du texte des PDF produits et adresses des documents."""

import io

from pypdf import PdfReader

EXPORTS = "/api/documents/exports/"


def text_of(data):
    """Texte des pages ; les espaces insécables et retours sont ramenés à un espace."""
    pages = PdfReader(io.BytesIO(data)).pages
    return " ".join(" ".join(page.extract_text() for page in pages).split())


def receipt_url(payment_id):
    return f"/api/payments/{payment_id}/receipt.pdf"


def card_url(student):
    return f"/api/students/{student.id}/report-card.pdf"


def get_card(client, student, sequence, **params):
    return client.get(card_url(student), {"sequence": str(sequence.id), **params})


def ask_export(client, classroom, sequence):
    url = f"/api/classrooms/{classroom.id}/report-cards/export/"
    return client.post(url, {"sequence": str(sequence.id)}, format="json")
