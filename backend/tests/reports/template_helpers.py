"""Documents vierges et zones pour les tests des modèles."""

import io

from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from reportlab.pdfgen.canvas import Canvas

URL = "/api/document-templates/"
CARDS = "/api/student-cards/print/"


def blank_pdf(pages=1, size=(595.3, 841.9), text="Bulletin vierge"):
    output = io.BytesIO()
    canvas = Canvas(output, pagesize=size)
    for _ in range(pages):
        canvas.drawString(40, 40, text)
        canvas.showPage()
    canvas.save()
    return output.getvalue()


def blank_image(size=(700, 990), fmt="PNG"):
    output = io.BytesIO()
    Image.new("RGB", size, "#ddeeff").save(output, fmt)
    return output.getvalue()


def send(client, kind="report_card", data=None, back=None, **fields):
    files = {"file": SimpleUploadedFile("vierge.pdf", blank_pdf() if data is None else data)}
    if back is not None:
        files["back"] = SimpleUploadedFile("verso.png", back)
    return client.post(URL, {"kind": kind, **files, **fields}, format="multipart")


def zone(key, y, x=20, width=80, height=8, **more):
    return {"key": key, "x": x, "y": y, "width": width, "height": height, "size": 11, **more}


def marks(columns=("subject", "value"), **more):
    sizes = [{"key": key, "width": 40} for key in columns]
    return zone("marks", 90, height=100, columns=sizes, **more)


REPORT_ZONES = [
    zone("student_name", 40),
    zone("classroom", 50),
    zone("period", 60),
    marks(),
    zone("average", 200),
]
CARD_ZONES = [
    zone("student_name", 5, x=30, width=50),
    zone("matricule", 15, x=30, width=50),
    zone("photo", 5, x=3, width=22, height=30),
]


def save_zones(client, template_id, zones):
    return client.patch(f"{URL}{template_id}/", {"zones": zones}, format="json")


def used_template(client, kind="report_card", zones=None, **sent):
    """Modèle importé, rempli et mis en service."""
    template = send(client, kind, **sent).json()
    zones = zones or (REPORT_ZONES if kind == "report_card" else CARD_ZONES)
    assert save_zones(client, template["id"], zones).status_code == 200
    response = client.post(f"{URL}{template['id']}/use/")
    assert response.status_code == 200, response.content
    return response.json()
