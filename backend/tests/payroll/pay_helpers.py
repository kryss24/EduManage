"""Raccourcis des tests des heures et de la paie."""

import datetime

from apps.payroll.models import TeachingHour
from tests.attendance.attendance_helpers import MONDAY, done, refused, rules
from tests.checkins.checkin_helpers import at, note
from tests.finance.salary_helpers import cancel_salary, pay_salary

__all__ = ["MONDAY", "at", "cancel_salary", "done", "note", "refused", "rules"]
URL = "/api/payroll/"
WEEK = datetime.timedelta(days=7)
SEPTEMBER, OCTOBER = "2026-09", "2026-10"


def read(client, path, **params):
    response = client.get(f"{URL}{path}", params)
    assert response.status_code == 200, response.content
    return response.json()


def teach(direction, teacher, classroom, day=MONDAY, arrived="07:28"):
    """Une matinée faite : arrivée notée, appel du matin terminé."""
    response = note(direction, teacher, day=day, status="PRESENT", arrived_at=arrived)
    assert response.status_code == 200, response.content
    done(direction, classroom, day=day)


def states(client, teacher, month=SEPTEMBER):
    body = read(client, f"teachers/{teacher.pk}/hours/", month=month)
    return [(row["start_time"], row["status"], row["cause"]) for row in reversed(body["hours"])]


def ids(**filters):
    return [str(pk) for pk in TeachingHour.objects.filter(**filters).values_list("pk", flat=True)]


def decide(client, hours, status="VALIDATED", reason=""):
    data = {"hours": hours, "status": status, "reason": reason}
    return client.post(f"{URL}hours/decide/", data, format="json")


def validate(client, teacher, month=SEPTEMBER):
    """Valide tout ce qui attend."""
    read(client, f"teachers/{teacher.pk}/hours/", month=month)
    assert decide(client, ids(status="PENDING")).status_code == 204


def slip(client, teacher, month=SEPTEMBER):
    return read(client, "payslip/", teacher=str(teacher.pk), month=month)


def pay(client, teacher, month=SEPTEMBER, **fields):
    return pay_salary(client, teacher, month, **fields)


def paid(client, teacher, month=SEPTEMBER, **fields):
    response = pay(client, teacher, month, **fields)
    assert response.status_code == 201, response.content
    return response.json()


def correct(client, pk, reason="Cours non donné"):
    return client.post(f"{URL}corrections/{pk}/", {"reason": reason}, format="json")


def deduct(client, teacher, amount, reason="Cours non fait", month=SEPTEMBER):
    data = {"month": month, "amount": amount, "reason": reason}
    return client.put(f"{URL}teachers/{teacher.pk}/deduction/", data, format="json")
