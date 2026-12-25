"""Socle des tests des salaires et des rapports."""

import csv
import uuid

TEACHERS = "/api/salaries/teachers/"
URL = "/api/salaries/payments/"
MINE = "/api/teachers/me/salaries/"
RECOVERY = "/api/reports/recovery/"
UNPAID = "/api/reports/unpaid/"
UNPAID_CSV = "/api/reports/unpaid/export.csv"
BALANCE = "/api/reports/balance/"
LEDGER_CSV = "/api/reports/transactions/export.csv"


def pay_salary(client, teacher, month="2026-12", key=None, **fields):
    data = {
        "teacher": str(teacher.id),
        "month": month,
        "payment_method": "BANK_TRANSFER",
        **fields,
    }
    headers = {"Idempotency-Key": str(key or uuid.uuid4())}
    return client.post(URL, data, format="json", headers=headers)


def cancel_salary(client, payment_id, reason="Erreur de saisie"):
    return client.post(f"{URL}{payment_id}/cancel/", {"reason": reason}, format="json")


def read_csv(response):
    """Contenu d'un export : en-tête puis lignes, découpées en cellules."""
    assert response.status_code == 200
    text = b"".join(response.streaming_content).decode("utf-8")
    assert text.startswith("\ufeff")
    return list(csv.reader(text[1:].splitlines(), delimiter=";"))
