"""Numéro et code d'intégrité des reçus."""

from __future__ import annotations

import base64
import datetime
import hashlib
import hmac

from django.conf import settings

from apps.academics.api.services.context import school_zone
from apps.tenants.models import School

from .models import Payment, Receipt, ReceiptCounter


def next_number(counters, prefix: str, school: School, year: int) -> str:
    """Numéro suivant de l'école pour l'année civile, d'après le modèle compteur donné.

    À appeler dans la transaction du paiement : si elle échoue, le numéro
    n'est pas consommé. Il n'y a donc ni trou ni doublon.
    """
    counters.objects.get_or_create(school=school, year=year)
    counter = counters.objects.select_for_update().get(school=school, year=year)
    counter.last_number += 1
    counter.save(update_fields=["last_number", "updated_at"])
    return f"{prefix}-{year}-{counter.last_number:06d}"


def compute_integrity_code(payment: Payment, number: str) -> str:
    """HMAC-SHA256 de (école, numéro, élève, montant, date), abrégé pour être recopié.

    80 bits suffisent : un code ne se vérifie qu'en ligne, avec un compte et
    un nombre d'essais limité.
    """
    paid_at = payment.paid_at.astimezone(datetime.UTC).isoformat()
    message = "|".join(
        [str(payment.school_id), number, str(payment.student_id), str(payment.amount), paid_at]
    )
    digest = hmac.new(settings.RECEIPT_SIGNING_KEY.encode(), message.encode(), hashlib.sha256)
    code = base64.b32encode(digest.digest()[:10]).decode()
    return "-".join(code[i : i + 4] for i in range(0, 16, 4))


def issue_receipt(payment: Payment) -> Receipt:
    local_year = payment.paid_at.astimezone(school_zone(payment.school)).year
    number = next_number(ReceiptCounter, "EDU", payment.school, local_year)
    return Receipt.objects.create(
        school=payment.school,
        payment=payment,
        number=number,
        issued_at=payment.paid_at,
        integrity_code=compute_integrity_code(payment, number),
    )


def is_authentic(receipt: Receipt, code: str) -> bool:
    """Compare le code présenté à celui recalculé depuis le paiement enregistré.

    Un montant changé directement en base est donc détecté aussi.
    """
    expected = compute_integrity_code(receipt.payment, receipt.number).replace("-", "")
    given = code.replace("-", "").replace(" ", "").upper()
    return hmac.compare_digest(expected.encode(), given.encode())
