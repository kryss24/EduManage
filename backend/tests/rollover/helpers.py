"""Appels de l'assistant et bulletins d'une année entière."""

from django.utils import timezone

from apps.academics.models import Enrollment
from apps.grades.models import ReportCard
from tests.academics.student_helpers import make_student

URL = "/api/year-plans/"


def start(client, **body):
    response = client.post(URL, body, format="json")
    assert response.status_code == 201, response.json()
    return response.json()


def save(client, plan, **answers):
    return client.patch(f"{URL}{plan['id']}/", {"answers": answers}, format="json")


def create(client, plan):
    return client.post(f"{URL}{plan['id']}/create/")


def pupils(client, plan, classroom=None):
    params = {"classroom": str(classroom.pk)} if classroom else {}
    response = client.get(f"{URL}{plan['id']}/pupils/", params)
    assert response.status_code == 200
    return response.json()


def decide(client, plan, student, outcome, target="", reason=""):
    body = {"outcome": outcome, "target": target, "reason": reason}
    return client.put(f"{URL}{plan['id']}/pupils/{student.pk}/", body, format="json")


def marked(classroom, average, sequences=6, **fields):
    """Élève avec le même bulletin à chaque séquence."""
    student = make_student(classroom, **fields)
    for sequence in classroom.academic_year.sequences.order_by("number")[:sequences]:
        ReportCard.objects.create(
            school=classroom.school,
            student=student,
            classroom=classroom,
            sequence=sequence,
            average=average,
            class_average=average,
            rank=1,
            class_size=1,
            appreciation="Bien",
            pass_threshold=10,
            published_at=timezone.now(),
        )
    return student


def class_of(student, label="2027-2028"):
    row = Enrollment.objects.filter(student=student, academic_year__label=label)
    return row.values_list("classroom__name", flat=True).first()
