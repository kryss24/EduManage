"""Logo, cachet et signature : droits, offre, contrôle des images, isolation."""

import io

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError, transaction
from PIL import Image

from apps.core.models import AuditLog
from apps.tenants.identity import printable_images
from apps.tenants.models import School, SchoolImage
from tests.factories import SchoolFactory, UserFactory

URL = "/api/school-settings/images/"

pytestmark = pytest.mark.django_db


@pytest.fixture
def school(db):
    return SchoolFactory(plan=School.Plan.STANDARD)


@pytest.fixture
def direction(auth_client, school):
    return auth_client(UserFactory(school=school))


def picture(fmt="PNG", size=(500, 300), mode="RGB", **options):
    output = io.BytesIO()
    Image.new(mode, size, None).save(output, fmt, **options)
    return output.getvalue()


def send(client, kind="logo", data=None, name="image.png"):
    file = SimpleUploadedFile(name, picture() if data is None else data)
    return client.post(f"{URL}{kind}/", {"image": file}, format="multipart")


@pytest.mark.parametrize("kind", ["logo", "stamp", "signature"])
def test_direction_sends_replaces_reads_and_deletes_an_image(direction, school, kind):
    empty = {"logo_url": None, "stamp_url": None, "signature_url": None, "logo_allowed": True}
    assert direction.get(URL).json() == empty
    first = send(direction, kind).json()[f"{kind}_url"]
    second = send(direction, kind, picture(size=(90, 90))).json()[f"{kind}_url"]
    assert first != second  # l'adresse change avec l'image
    assert SchoolImage.objects.count() == 1

    shown = direction.get(second, headers={"Accept": "image/*"})
    assert shown["Content-Type"] == "image/jpeg"
    assert "private" in shown["Cache-Control"]
    assert Image.open(io.BytesIO(shown.content)).size == (90, 90)

    assert direction.delete(f"{URL}{kind}/").status_code == 204
    assert direction.delete(f"{URL}{kind}/").status_code == 204
    assert direction.get(second).status_code == 404
    logs = AuditLog.objects.filter(action="update_school_identity", school=school)
    assert logs.count() == 3  # la seconde suppression n'a rien changé
    assert all(log.metadata["image"] == kind for log in logs)


def test_metadata_is_removed(direction):
    exif = Image.Exif()
    exif[0x010E] = "position secrete"
    send(direction, "stamp", picture("JPEG", exif=exif))
    stored = SchoolImage.objects.get()
    assert b"secrete" not in bytes(stored.data)
    assert stored.byte_size == len(stored.data) <= 60 * 1024


@pytest.mark.parametrize(
    ("data", "code"),
    [
        (b"<svg xmlns='http://www.w3.org/2000/svg'/>", "invalid_image_format"),
        (b"%PDF-1.4", "invalid_image_format"),
        (picture("GIF"), "invalid_image_format"),
        (picture()[:60], "invalid_image_format"),
        (b"0" * (2 * 1024 * 1024 + 1), "file_too_large"),
        (picture(size=(8001, 1)), "image_dimensions_too_large"),
    ],
)
def test_wrong_images_are_refused(direction, data, code):
    response = send(direction, data=data)
    assert response.status_code == 400
    assert response.json()["code"] == code
    assert list(response.json()) == ["image", "code"]
    assert not SchoolImage.objects.exists()


def test_a_missing_file_and_an_unknown_kind(direction):
    assert direction.post(f"{URL}logo/", {}, format="multipart").status_code == 400
    assert send(direction, "banner").status_code == 404
    assert direction.get(f"{URL}banner/").status_code == 404


def test_the_logo_needs_a_plan_that_includes_it(auth_client):
    starter = SchoolFactory(plan=School.Plan.STARTER)
    client = auth_client(UserFactory(school=starter))
    response = send(client, "logo")
    assert (response.status_code, response.json()["code"]) == (403, "plan_feature_unavailable")
    assert client.get(URL).json()["logo_allowed"] is False
    assert send(client, "stamp").status_code == 200  # cachet et signature : toutes les offres


def test_a_logo_is_no_longer_printed_after_a_downgrade(direction, school):
    send(direction, "logo")
    send(direction, "stamp")
    assert set(printable_images(school)) == {"logo", "stamp"}
    school.plan = School.Plan.STARTER
    assert set(printable_images(school)) == {"stamp"}
    assert direction.delete(f"{URL}logo/").status_code == 204


# Rôle : (liste, lire le logo, lire le cachet ou la signature, modifier).
RIGHTS = {
    "SCHOOL_ADMIN": (200, 200, 200, 200),
    "TEACHER": (403, 200, 403, 403),
    "CASHIER": (403, 200, 403, 403),
    "PARENT": (403, 200, 403, 403),
}


@pytest.mark.parametrize("role", RIGHTS)
def test_rights(auth_client, direction, school, role):
    for kind in ("logo", "stamp", "signature"):
        send(direction, kind)
    client = auth_client(UserFactory(school=school, role=role))
    listed, logo, secret, changed = RIGHTS[role]
    assert client.get(URL).status_code == listed
    assert client.get(f"{URL}logo/").status_code == logo
    for kind in ("stamp", "signature"):
        assert client.get(f"{URL}{kind}/").status_code == secret
    for kind in ("logo", "stamp", "signature"):
        assert send(client, kind).status_code == changed
        if changed == 403:
            assert client.delete(f"{URL}{kind}/").status_code == 403


def test_images_need_an_account_and_stay_in_their_school(api_client, auth_client, direction):
    send(direction, "logo")
    direction.credentials()
    assert direction.get(f"{URL}logo/").status_code == 401
    other = auth_client(UserFactory(school=SchoolFactory()))
    assert other.get(f"{URL}logo/").status_code == 404
    assert other.get(URL).json()["logo_url"] is None


def test_the_super_admin_names_the_school(auth_client, school):
    root = auth_client(UserFactory(role="SUPER_ADMIN", school=None))
    assert root.get(URL).status_code == 400
    root.credentials(
        HTTP_AUTHORIZATION=root._credentials["HTTP_AUTHORIZATION"], HTTP_X_SCHOOL_ID=str(school.id)
    )
    assert send(root, "logo").status_code == 200
    assert SchoolImage.objects.get().school == school


def test_the_database_refuses_a_duplicate_or_an_oversized_image(school):
    fields = {"school": school, "kind": "logo", "content_type": "image/jpeg", "sha256": "a" * 64}
    SchoolImage.objects.create(data=b"x", byte_size=1, **fields)
    for size, kind in ((1, "logo"), (60 * 1024 + 1, "stamp")):
        row = SchoolImage(data=b"x", byte_size=size, **{**fields, "kind": kind})
        with pytest.raises(IntegrityError), transaction.atomic():
            SchoolImage.objects.bulk_create([row])
