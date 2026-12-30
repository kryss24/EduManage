"""Photo d'un justificatif : assez grande pour être lue, sans rien garder du fichier reçu."""

import hashlib
import io

from apps.core.uploads import DECODING_ERRORS, MAX_UPLOAD_BYTES, ImageError, decode_image

from .models import MAX_PROOF_BYTES, Justification, JustificationProof

_ENCODINGS = [(1600, 80), (1600, 60), (1300, 55), (1000, 45), (800, 35)]


def read_proof(upload) -> bytes:
    if upload.size > MAX_UPLOAD_BYTES * 2:
        raise ImageError("La photo dépasse 4 Mo.", "file_too_large", "proof")
    try:
        image = decode_image(upload.read(), "proof", side=_ENCODINGS[0][0])
    except DECODING_ERRORS as exc:
        raise ImageError("Envoyez une photo PNG ou JPG.", field="proof") from exc
    data = b""
    for side, quality in _ENCODINGS:
        resized = image.copy()
        resized.thumbnail((side, side))
        output = io.BytesIO()
        resized.save(output, "JPEG", quality=quality, optimize=True)
        data = output.getvalue()
        if len(data) <= MAX_PROOF_BYTES:
            break
    return data


def save_proof(justification: Justification, data: bytes) -> None:
    JustificationProof.objects.create(
        school=justification.school,
        justification=justification,
        data=data,
        byte_size=len(data),
        sha256=hashlib.sha256(data).hexdigest(),
    )
