"""Logo d'exemple : une petite maison sur un rond bleu."""

import io

from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image, ImageDraw

from apps.core.uploads import process_image
from apps.tenants.identity import Kind, store_image
from apps.tenants.models import SchoolImage

from .context import DemoContext


def _drawing() -> bytes:
    image = Image.new("RGB", (120, 120), "white")
    pen = ImageDraw.Draw(image)
    pen.ellipse((2, 2, 118, 118), fill="#0b4a9a")
    pen.polygon([(60, 24), (102, 56), (18, 56)], fill="#f96604")
    pen.rectangle((32, 58, 88, 92), fill="white")
    pen.rectangle((53, 70, 67, 92), fill="#032b61")
    output = io.BytesIO()
    image.save(output, "PNG")
    return output.getvalue()


def seed_logo(ctx: DemoContext):
    """Une seule école en a un : l'autre montre les documents sans logo."""
    if not ctx.config.get("logo") or SchoolImage.objects.for_school(ctx.school).exists():
        return
    upload = SimpleUploadedFile("logo.png", _drawing())
    store_image(ctx.school, Kind.LOGO, process_image(upload))
    ctx.summary["school_images"] += 1
