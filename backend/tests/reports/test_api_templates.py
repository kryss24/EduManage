"""Modèles de l'école : import, zones, mise en service, droits."""

import io

import pytest
from PIL import Image
from pypdf import PdfReader

from apps.core.models import AuditLog
from apps.reports.models import DocumentTemplate, TemplatePage, TemplateVersion
from tests.factories import UserFactory

from .document_helpers import text_of
from .template_helpers import (
    CARD_ZONES,
    REPORT_ZONES,
    URL,
    blank_image,
    blank_pdf,
    marks,
    save_zones,
    send,
    used_template,
    zone,
)

pytestmark = pytest.mark.django_db


def test_a_blank_pdf_becomes_a_draft(direction, school):
    response = send(direction, name="Bulletin du lycée")
    assert response.status_code == 201, response.content
    body = response.json()
    assert (body["name"], body["width"], body["height"]) == ("Bulletin du lycée", 210, 297)
    assert (body["zones"], body["is_used"], body["has_unused_changes"]) == ([], False, False)
    assert body["missing_zones"] == ["student_name", "classroom", "period", "marks", "average"]
    assert direction.get(URL).json()["results"] == [body]

    shown = direction.get(body["pages"][0]["url"], headers={"Accept": "image/*"})
    assert shown["Content-Type"] == "image/jpeg"
    image = Image.open(io.BytesIO(shown.content))
    assert image.size == (1654, 2339)
    # Le texte du PDF est bien dessiné : des points foncés en bas à gauche.
    assert min(image.convert("L").crop((100, 2150, 500, 2260)).getdata()) < 100
    log = AuditLog.objects.get(action="import_document_template")
    assert log.metadata == {"kind": "report_card", "name": "Bulletin du lycée"}


@pytest.mark.parametrize(
    ("kind", "data", "size", "sides"),
    [
        ("report_card", blank_image(), (210, 297), ["front"]),
        ("report_card", blank_image((990, 700), "JPEG"), (297, 210), ["front"]),
        ("student_card", blank_image((856, 540)), (85.6, 54), ["front"]),
        ("student_card", blank_image((540, 856)), (54, 85.6), ["front"]),
        ("student_card", blank_pdf(2, (242, 153)), (85.6, 54), ["front", "back"]),
    ],
)
def test_the_paper_follows_the_file(direction, kind, data, size, sides):
    body = send(direction, kind, data).json()
    assert (body["width"], body["height"]) == size
    assert [page["side"] for page in body["pages"]] == sides
    assert body["name"].startswith("Bulletin 20" if kind == "report_card" else "Carte d'élève 20")


def test_a_card_can_have_its_back_in_a_second_file(direction):
    body = send(direction, "student_card", blank_image((856, 540)), blank_image((400, 400))).json()
    assert [page["side"] for page in body["pages"]] == ["front", "back"]
    sizes = {Image.open(io.BytesIO(bytes(p.data))).size for p in TemplatePage.objects.all()}
    assert len(sizes) == 1  # les deux faces ont la même taille


@pytest.mark.parametrize(
    ("kind", "data", "back", "code"),
    [
        ("report_card", b"%PDF-1.7 abime", None, "invalid_image_format"),
        ("report_card", b"<html>bonjour</html>", None, "invalid_image_format"),
        ("report_card", blank_image()[:200], None, "invalid_image_format"),
        ("report_card", blank_pdf(2), None, "too_many_pages"),
        ("student_card", blank_pdf(3), None, "too_many_pages"),
        ("student_card", blank_pdf(2), blank_image(), "too_many_pages"),
        ("report_card", blank_pdf(), blank_image(), "too_many_pages"),
        ("report_card", b"%PDF-" + b"0" * (4 * 1024 * 1024), None, "file_too_large"),
    ],
)
def test_refused_files(direction, kind, data, back, code):
    response = send(direction, kind, data, back)
    assert (response.status_code, response.json()["code"]) == (400, code)
    assert not DocumentTemplate.objects.exists()


def test_nothing_of_the_received_file_is_kept(direction):
    send(direction, data=blank_pdf() + b"\n% secret-cache")
    data = bytes(TemplatePage.objects.get().data)
    assert data.startswith(b"\xff\xd8") and b"secret-cache" not in data


def test_the_number_of_templates_is_limited(direction, monkeypatch):
    monkeypatch.setattr("apps.reports.template_services.MAX_TEMPLATES", 1)
    assert send(direction).status_code == 201
    assert send(direction).json()["code"] == "template_limit"
    assert send(direction, "student_card", blank_image((856, 540))).status_code == 201


def test_zones_are_saved_with_their_defaults(direction):
    template = send(direction).json()
    body = save_zones(direction, template["id"], [marks(), zone("rank", 210.04)]).json()
    table, rank = body["zones"]
    assert (table["width"], table["header"], table["borders"], table["row_height"]) == (
        80,
        True,
        True,
        7,
    )
    assert rank["y"] == 210 and "columns" not in rank
    assert (rank["side"], rank["align"], rank["color"]) == ("front", "left", "#032b61")
    assert body["missing_zones"] == ["student_name", "classroom", "period", "average"]


@pytest.mark.parametrize(
    "zones",
    [
        [zone("rank", 10), zone("rank", 30)],  # deux fois la même
        [zone("rank", 295)],  # dépasse en bas
        [zone("rank", 10, x=150)],  # dépasse à droite
        [zone("birth_date", 10)],  # n'existe pas sur un bulletin
        [zone("rank", 10, side="back")],  # pas de verso
        [zone("marks", 90)],  # tableau sans colonnes
        [marks(("subject", "subject"))],
        [marks(("subject", "value", "points", "teacher", "coefficient"))],  # 200 mm, trop large
        [zone("rank", 10, color="red")],
        [zone("rank", "NaN")],
        [zone("rank", "Infinity")],
        [zone("rank", 10, size=200)],
        [zone("adresse_du_parent", 10)],
        [zone("mask", 10)],  # un cache sans couleur
        [zone("mask", 10, cover="white")],
        [zone("mask", 10, cover="#ffffff")] * 61,
    ],
)
def test_refused_zones(direction, zones):
    template = send(direction).json()
    assert save_zones(direction, template["id"], zones).status_code == 400
    assert DocumentTemplate.objects.get().zones == []


def test_a_qr_too_small_to_be_read_is_refused(direction):
    template = send(direction, "student_card", blank_image((856, 540))).json()
    for side, code in ((17, 400), (18, 200)):
        zones = [zone("qr_code", 20, x=60, width=side, height=side)]
        assert save_zones(direction, template["id"], zones).status_code == code


def test_a_template_is_used_once_complete(direction, school):
    template = send(direction).json()
    url = f"{URL}{template['id']}/use/"
    save_zones(direction, template["id"], REPORT_ZONES[:4])
    refused = direction.post(url)
    assert (refused.status_code, refused.json()["code"]) == (409, "template_incomplete")
    assert refused.json()["missing"] == ["average"] and "Moyenne" in refused.json()["detail"]

    save_zones(direction, template["id"], REPORT_ZONES)
    assert direction.post(url).json()["is_used"] is True
    direction.post(url)  # rien n'a changé : pas de nouvelle version
    assert TemplateVersion.objects.count() == 1

    changed = save_zones(direction, template["id"], [*REPORT_ZONES, zone("rank", 220)]).json()
    assert (changed["is_used"], changed["has_unused_changes"]) == (True, True)
    assert direction.post(url).json()["has_unused_changes"] is False
    assert list(TemplateVersion.objects.values_list("number", flat=True)) == [2, 1]


def test_only_one_template_of_each_kind_is_used(direction):
    first = used_template(direction)
    card = used_template(direction, "student_card", data=blank_image((856, 540)))
    second = used_template(direction)
    used = {t["id"] for t in direction.get(URL).json()["results"] if t["is_used"]}
    assert used == {card["id"], second["id"]} and first["id"] not in used

    for _ in range(2):  # sans effet la seconde fois
        response = direction.post(f"{URL}use-standard/", {"kind": "report_card"}, format="json")
        assert response.status_code == 204
    assert [t.pk for t in DocumentTemplate.objects.filter(is_used=True)] == [
        DocumentTemplate.objects.get(kind="student_card").pk
    ]
    assert AuditLog.objects.filter(action="use_standard_document").count() == 1


def test_the_example_uses_a_fictional_pupil(direction, school, students):
    template = send(direction).json()
    save_zones(direction, template["id"], REPORT_ZONES)
    response = direction.get(f"{URL}{template['id']}/example/")
    text = text_of(response.content)
    for expected in ("Awa EXEMPLE", "CM2 A", "Mathématiques", "15,50", "14,42 / 20", "EXEMPLE"):
        assert expected in text
    assert students[0].last_name not in text

    card = send(direction, "student_card", blank_image((856, 540)), blank_image()).json()
    save_zones(direction, card["id"], [*CARD_ZONES, zone("school_name", 5, x=5, side="back")])
    text = text_of(direction.get(f"{URL}{card['id']}/example/").content)
    assert "Awa EXEMPLE" in text and school.name in text


def test_an_unused_template_is_really_deleted(direction):
    template = used_template(direction)
    assert direction.delete(f"{URL}{template['id']}/").status_code == 204
    assert not DocumentTemplate.objects.exists() and not TemplatePage.objects.exists()
    assert direction.get(f"{URL}{template['id']}/").status_code == 404


@pytest.mark.parametrize("role", ["TEACHER", "CASHIER", "PARENT"])
def test_only_the_direction_manages_templates(auth_client, direction, school, role):
    template = send(direction).json()
    client = auth_client(UserFactory(school=school, role=role))
    detail = f"{URL}{template['id']}/"
    assert send(client).status_code == 403
    for path in (URL, detail, f"{detail}pages/front/", f"{detail}example/"):
        assert client.get(path).status_code == 403
    assert client.post(f"{detail}use/").status_code == 403
    assert client.delete(detail).status_code == 403


def test_another_school_sees_nothing(auth_client, direction, other_school):
    template = send(direction).json()
    stranger = auth_client(UserFactory(school=other_school))
    detail = f"{URL}{template['id']}/"
    assert stranger.get(URL).json()["results"] == []
    for path in (detail, f"{detail}pages/front/", f"{detail}example/"):
        assert stranger.get(path).status_code == 404
    assert stranger.post(f"{detail}use/").status_code == 404
    assert direction.get(f"{detail}pages/back/").status_code == 404


def test_a_filled_document_is_really_erased(direction):
    """L'ancien texte disparaît de l'image imprimée, pas seulement de la vue."""
    template = send(direction, data=blank_pdf(text="Ancien nom : Paul")).json()

    def darkest():
        pdf = direction.get(f"{URL}{template['id']}/example/").content
        image = PdfReader(io.BytesIO(pdf)).pages[0].images[0].image.convert("L")
        return min(image.crop((100, 2150, 700, 2260)).getdata())

    save_zones(direction, template["id"], [zone("rank", 20)])
    assert darkest() < 100
    masks = [zone("mask", 275, x=10, height=15, cover="#ffffff"), zone("mask", 5, cover="#ffeecc")]
    assert save_zones(direction, template["id"], masks).status_code == 200  # plusieurs caches
    assert darkest() > 240
    # Le document gardé, lui, est intact : l'école peut déplacer ses caches.
    page = bytes(TemplatePage.objects.get().data)
    assert min(Image.open(io.BytesIO(page)).convert("L").getdata()) < 100
