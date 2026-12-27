"""Un enseignant dans deux écoles : son compte a été créé par la première."""

from apps.accounts.models import SchoolAccess
from tests.factories import ClassroomTeacherFactory, SubjectFactory, TeacherFactory

SCHOOLS = "/api/teacher/schools/"
REQUESTS = "/api/teacher/school-requests/"
TEACHERS = "/api/teachers/"
USERS = "/api/users/"


def hire(direction, email, **fields):
    """La direction saisit une fiche et demande un compte."""
    data = {
        "first_name": "Luc",
        "last_name": "Ewane",
        "phone": "+237 677889900",
        "email": email,
        "language_section": "FR",
        "create_account": True,
        **fields,
    }
    return direction.post(TEACHERS, data, format="json")


def teach(user, classroom, **fields):
    """Fiche, classe et matière dans l'école de cette classe, déjà acceptée."""
    SchoolAccess.objects.get_or_create(user=user, school=classroom.school, role="TEACHER")
    teacher = TeacherFactory(school=classroom.school, user=user, **fields)
    ClassroomTeacherFactory(classroom=classroom, teacher=teacher)
    SubjectFactory(classroom=classroom, teacher=teacher)
    return teacher


def pending_request(client) -> dict:
    (request,) = client.get(SCHOOLS).json()["requests"]
    return request


def answer(client, request_id, action):
    return client.post(f"{REQUESTS}{request_id}/{action}/")
