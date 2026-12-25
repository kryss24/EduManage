"""Photos : contrôle du contenu, ré-encodage, accès protégé."""

import io

import pytest
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError, transaction
from PIL import Image
from rest_framework.test import APIClient
from rest_framework.throttling import ScopedRateThrottle, UserRateThrottle
from rest_framework.views import APIView

from apps.academics.models import StudentPhoto
from tests.factories import (
    GuardianFactory,
    StudentGuardianFactory,
    TeacherFactory,
    UserFactory,
)

from .student_helpers import URL, make_classroom, make_student

pytestmark = pytest.mark.django_db


@pytest.fixture
def student(school):
    return make_student(make_classroom(school))


@pytest.fixture
def direction(auth_client, school):
    return auth_client(UserFactory(school=school))


def image_bytes(fmt="JPEG", size=(1200, 900), mode="RGB", image=None, **options):
    output = io.BytesIO()
    (image or Image.new(mode, size, None)).save(output, fmt, **options)
    return output.getvalue()


def photo_url(student):
    return f"{URL}{student.id}/photo/"


def upload(client, student, data, name="photo.jpg", content_type="image/jpeg"):
    file = SimpleUploadedFile(name, data, content_type=content_type)
    return client.post(photo_url(student), {"photo": file}, format="multipart")


@pytest.mark.parametrize(
    ("fmt", "mode"),
    [
        ("JPEG", "RGB"),
        ("JPEG", "L"),
        ("JPEG", "CMYK"),
        ("PNG", "RGB"),
        ("PNG", "RGBA"),
        ("PNG", "P"),
    ],
)
def test_valid_photo_is_resized_and_served(direction, student, fmt, mode):
    response = upload(direction, student, image_bytes(fmt, mode=mode))
    assert response.status_code == 200, response.content
    address = response.json()["photo_url"]
    assert direction.get(f"{URL}{student.id}/").json()["photo_url"] == address

    served = direction.get(address, headers={"accept": "image/avif,image/*;q=0.8"})
    assert served.status_code == 200
    assert served["Content-Type"] == "image/jpeg"
    assert "private" in served["Cache-Control"]
    assert served["X-Content-Type-Options"] == "nosniff"
    result = Image.open(io.BytesIO(served.content))
    assert (result.format, result.size) == ("JPEG", (400, 300))


def test_metadata_is_removed_and_orientation_kept(direction, student):
    exif = Image.Exif()
    exif[0x0112] = 6  # photo prise téléphone tourné
    exif[0x010F] = "MARQUE-SECRETE"
    data = image_bytes(exif=exif, comment=b"COMMENTAIRE-SECRET")
    assert b"MARQUE-SECRETE" in data
    upload(direction, student, data)
    stored = bytes(StudentPhoto.objects.get().data)
    assert b"SECRET" not in stored
    result = Image.open(io.BytesIO(stored))
    assert not result.getexif()
    assert result.size == (300, 400)


def test_noisy_photo_fits_the_stored_size(direction, student):
    noise = Image.effect_noise((700, 700), 120).convert("RGB")
    assert upload(direction, student, image_bytes(image=noise, quality=80)).status_code == 200
    assert StudentPhoto.objects.get().byte_size <= 60 * 1024


@pytest.mark.parametrize(
    ("data", "code"),
    [
        (b"MZ\x90\x00 executable renomme", "invalid_image_format"),
        (b"<svg xmlns='http://www.w3.org/2000/svg'><script/></svg>", "invalid_image_format"),
        (image_bytes("GIF", mode="P"), "invalid_image_format"),
        (image_bytes("PNG")[:200], "invalid_image_format"),
        (b"\xff\xd8\xff" + b"0" * (2 * 1024 * 1024), "file_too_large"),
        (image_bytes("PNG", size=(8001, 1), mode="1"), "image_dimensions_too_large"),
        (image_bytes("PNG", size=(6000, 6000), mode="1"), "image_dimensions_too_large"),
        (image_bytes("PNG", size=(20000, 20000), mode="1"), "invalid_image_format"),
    ],
    ids=["exe", "svg", "gif", "tronquée", "lourde", "large", "pixels", "bombe"],
)
def test_dangerous_files_are_refused(direction, student, data, code):
    response = upload(direction, student, data)
    assert response.status_code == 400
    assert response.json()["code"] == code
    assert isinstance(response.json()["photo"][0], str)
    assert not StudentPhoto.objects.exists()


def test_missing_file(direction, student):
    assert direction.post(photo_url(student), {}, format="multipart").status_code == 400
    assert direction.post(photo_url(student), {"photo": "x"}, format="json").status_code == 400


def test_replace_then_delete(direction, student):
    first = upload(direction, student, image_bytes()).json()["photo_url"]
    red = Image.new("RGB", (500, 500), "red")
    second = upload(direction, student, image_bytes(image=red)).json()["photo_url"]
    assert first != second
    assert StudentPhoto.objects.count() == 1
    assert direction.delete(photo_url(student)).status_code == 204
    assert direction.delete(photo_url(student)).status_code == 204
    assert direction.get(photo_url(student)).status_code == 404
    upload(direction, student, image_bytes())
    assert direction.delete(f"{URL}{student.id}/").status_code == 204


def test_photo_access_by_role(direction, auth_client, school, other_school, student):
    upload(direction, student, image_bytes())
    child = make_student(make_classroom(school, "CP2"))
    parent = UserFactory(school=school, role="PARENT")
    StudentGuardianFactory(student=child, guardian=GuardianFactory(school=school, user=parent))
    teacher = UserFactory(school=school, role="TEACHER")
    TeacherFactory(school=school, user=teacher)

    assert APIClient().get(photo_url(student)).status_code == 401
    expected = [
        (parent, 404, 403),
        (teacher, 404, 403),
        (UserFactory(school=school, role="CASHIER"), 403, 403),
        (UserFactory(school=other_school), 404, 404),
    ]
    for user, read, write in expected:
        client = auth_client(user)
        assert client.get(photo_url(student)).status_code == read
        assert upload(client, student, image_bytes()).status_code == write
        assert client.delete(photo_url(student)).status_code == write


def test_parent_sees_own_child_photo(direction, auth_client, school, student):
    upload(direction, student, image_bytes())
    parent = UserFactory(school=school, role="PARENT")
    StudentGuardianFactory(student=student, guardian=GuardianFactory(school=school, user=parent))
    assert auth_client(parent).get(photo_url(student)).status_code == 200


def test_database_limits_the_size(direction, student):
    upload(direction, student, image_bytes())
    with pytest.raises(IntegrityError), transaction.atomic():
        StudentPhoto.objects.update(byte_size=60 * 1024 + 1)


def test_photos_have_their_own_rate_limit(direction, student, monkeypatch):
    upload(direction, student, image_bytes())
    rates = {"user": "1/min", "student_photo": "2/min"}
    monkeypatch.setattr(APIView, "throttle_classes", [ScopedRateThrottle, UserRateThrottle])
    monkeypatch.setattr(ScopedRateThrottle, "THROTTLE_RATES", rates)
    monkeypatch.setattr(UserRateThrottle, "THROTTLE_RATES", rates)
    monkeypatch.setattr(UserRateThrottle, "rate", "1/min", raising=False)
    cache.clear()
    codes = [direction.get(photo_url(student)).status_code for _ in range(3)]
    assert codes == [200, 200, 429]
    assert [direction.get(URL).status_code for _ in range(2)] == [200, 429]
    cache.clear()
