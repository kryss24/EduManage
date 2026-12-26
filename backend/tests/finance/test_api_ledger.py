"""Historique réunissant pensions et salaires, et son export."""

import datetime
import gc
import tracemalloc

import pytest

from apps.core.models import AuditLog
from apps.finance.models import Payment, Receipt
from tests.factories import PaymentFactory, SalaryPaymentFactory, UserFactory

from .payment_helpers import URL, make_parent
from .salary_helpers import LEDGER_CSV, UNPAID_CSV, read_csv

pytestmark = [pytest.mark.django_db, pytest.mark.usefixtures("december")]


def at(*parts):
    return datetime.datetime(*parts, tzinfo=datetime.UTC)


@pytest.fixture
def moves(paying, teacher):
    """Deux entrées et deux sorties, dont une annulée de chaque côté."""
    installments, student = paying
    income = {"installment": installments[0], "student": student}
    return {
        "income": PaymentFactory(**income, amount=5_000, paid_at=at(2026, 11, 2)),
        "salary": SalaryPaymentFactory(
            teacher=teacher, month=datetime.date(2026, 11, 1), paid_at=at(2026, 11, 27, 23, 30)
        ),
        "wrong_income": PaymentFactory(
            **income, amount=700, paid_at=at(2026, 11, 28, 9), cancelled=True
        ),
        "wrong_salary": SalaryPaymentFactory(
            teacher=teacher, amount=900, note="@SUM(A1)", cancelled=True
        ),
    }


def test_salaries_are_expenses(cashier, school, teacher, moves):
    data = cashier.get(URL).json()
    assert data["count"] == 4
    assert [row["amount"] for row in data["results"]] == [900, 700, 150_000, 5_000]
    income, expense = data["results"][3], data["results"][2]
    assert list(income) == list(expense)
    assert income["entry_type"] == "INCOME"
    assert expense == {
        "id": str(moves["salary"].id),
        "receipt_number": "SAL-2026-000001",
        "entry_type": "EXPENSE",
        "school": str(school.id),
        "academic_year": "",
        "academic_year_label": "",
        "student": "",
        "student_matricule": "FR",
        "student_name": "Carine Fotso",
        "classroom": "",
        "classroom_name": "Salaires",
        "installment": "",
        "installment_label": "Salaire novembre 2026",
        "amount": 150_000,
        "payment_method": "BANK_TRANSFER",
        "note": "",
        "status": "VALID",
        "paid_at": "2026-11-28T00:30:00+01:00",
        "recorded_by_name": expense["recorded_by_name"],
        "cancelled_at": None,
        "cancelled_by_name": None,
        "cancellation_reason": None,
    }
    assert data["results"][0]["cancelled_at"] == "2026-12-01T11:00:00+01:00"


def test_filters_apply_to_both(cashier, paying, moves):
    classroom = paying[0][0].fee_config.classroom

    def amounts(**params):
        return [row["amount"] for row in cashier.get(URL, params).json()["results"]]

    assert amounts(entry_type="EXPENSE") == [900, 150_000]
    assert amounts(entry_type="INCOME") == [700, 5_000]
    assert amounts(status="CANCELLED") == [900, 700]
    assert amounts(ordering="amount") == [700, 900, 5_000, 150_000]
    # 27 novembre à 23 h 30 UTC est le 28 à Douala.
    assert amounts(date_from="2026-11-28", date_to="2026-11-28") == [700, 150_000]
    assert amounts(search="carine FOTSO") == [900, 150_000]
    assert amounts(search="SAL-2026-000001") == [150_000]
    assert amounts(classroom=classroom.id) == amounts(student=paying[1].id) == [700, 5_000]
    assert amounts(academic_year=classroom.academic_year_id) == [900, 700, 150_000, 5_000]
    assert amounts(academic_year="00000000-0000-4000-8000-000000000000") == []
    assert amounts(ordering="-amount", page=2, page_size=3) == [700]
    assert amounts(entry_type="EXPENSE", student=paying[1].id) == []
    for wrong in ({"ordering": "teacher"}, {"entry_type": "X"}, {"date_from": "x"}):
        assert cashier.get(URL, wrong).status_code == 400


def test_a_parent_never_sees_a_salary(auth_client, paying, moves):
    client = auth_client(make_parent(paying[1]))
    assert {row["entry_type"] for row in client.get(URL).json()["results"]} == {"INCOME"}
    assert client.get(URL, {"entry_type": "EXPENSE"}).json()["count"] == 0
    assert client.get(f"{URL}{moves['salary'].id}/").status_code == 404


def test_a_salary_is_not_a_receipt(cashier, moves):
    assert cashier.get(f"{URL}{moves['salary'].id}/").status_code == 404
    # Les filtres de la liste n'ont pas d'effet sur un reçu.
    assert cashier.get(f"{URL}{moves['income'].id}/", {"status": "CANCELLED"}).status_code == 200


def test_ledger_queries_do_not_grow(cashier, school, moves, django_assert_max_num_queries):
    for _ in range(8):
        SalaryPaymentFactory(teacher__school=school)
    with django_assert_max_num_queries(6):
        assert cashier.get(URL).json()["count"] == 12


def test_ledger_csv(cashier, moves):
    response = cashier.get(LEDGER_CSV, headers={"Accept": "text/csv"})
    assert response["Content-Disposition"] == 'attachment; filename="historique-2026-12-01.csv"'
    header, *rows = read_csv(response)
    columns = [header.index(name) for name in ("Entrée (FCFA)", "Sortie (FCFA)")]
    cancelled = header.index("Montant annulé (FCFA)")
    # Additionner une colonne donne le vrai mouvement : les annulés sont à part.
    totals = [sum(int(row[column] or 0) for row in rows) for column in (*columns, cancelled)]
    assert totals == [5_000, 150_000, 1_600]
    assert rows[2][:4] == ["28/11/2026 00:30", "SAL-2026-000001", "Sortie", "Carine Fotso"]
    assert rows[0][-1] == "'@SUM(A1)"
    assert [row[2] for row in read_csv(cashier.get(LEDGER_CSV, {"entry_type": "INCOME"}))[1:]] == [
        "Entrée",
        "Entrée",
    ]
    refused = cashier.get(LEDGER_CSV, {"ordering": "x"}, headers={"Accept": "text/csv"})
    assert (refused.status_code, refused["Content-Type"]) == (400, "application/json")


def test_exports_are_audited(auth_client, school, moves):
    user = UserFactory(school=school, role="CASHIER")
    client = auth_client(user)
    client.get(LEDGER_CSV, {"search": "Fotso"})
    client.get(UNPAID_CSV)
    logs = {log.action: log for log in AuditLog.objects.filter(action__startswith="export_")}
    assert set(logs) == {"export_transactions", "export_unpaid"}
    assert {log.user for log in logs.values()} == {user}
    assert logs["export_transactions"].metadata == {"filters": ["search"]}


def test_a_large_export_is_streamed(cashier, paying, moves):
    """3 000 lignes : la mémoire utilisée reste très en dessous du fichier complet."""
    template = moves["income"]
    fields = {
        "school": template.school,
        "student": template.student,
        "installment": template.installment,
        "cashier": template.cashier,
        "payment_method": "CASH",
        "note": "x" * 400,
        "amount": 1,
        "paid_at": template.paid_at,
    }
    payments = Payment.objects.bulk_create(Payment(**fields) for _ in range(3_000))
    Receipt.objects.bulk_create(
        Receipt(school=p.school, payment=p, number=f"T-{n}", issued_at=p.paid_at)
        for n, p in enumerate(payments)
    )
    response = cashier.get(LEDGER_CSV)
    assert response.streaming
    size = 0
    # Les objets des tests précédents retarderaient le ramasse-miettes : on les met
    # de côté, pour mesurer l'export et non le nombre de tests déjà passés.
    gc.freeze()
    gc.collect()
    tracemalloc.start()
    try:
        for chunk in response.streaming_content:
            size += len(chunk)
        peak = tracemalloc.get_traced_memory()[1]
    finally:
        tracemalloc.stop()
        gc.unfreeze()
    assert size > 1_200_000
    assert peak < 12_000_000, f"{peak / 1e6:.1f} Mo utilisés"
