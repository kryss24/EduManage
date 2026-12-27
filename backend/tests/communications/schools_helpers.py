"""Une famille dans deux écoles : le parent a été créé par la première."""

from rest_framework.test import APIClient

from apps.accounts.models import SchoolAccess, User
from tests.academics.student_helpers import create, guardian, make_classroom, make_student
from tests.conftest import login
from tests.factories import SchoolFactory, UserFactory

SCHOOLS = "/api/parent/schools/"
REQUESTS = "/api/parent/school-requests/"
USERS = "/api/users/"
GUARDIANS = "/api/guardians/"


def client_of(user, school=None) -> APIClient:
    """Un client par personne : `auth_client` n'en partage qu'un seul."""
    client = APIClient()
    token = login(APIClient(), user.email).json()["access"]
    headers = {"HTTP_X_SCHOOL_ID": str(school.pk)} if school else {}
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}", **headers)
    return client


def second_school(**fields):
    """École, sa direction connectée et une classe."""
    school = SchoolFactory(plan="STANDARD", **fields)
    direction = client_of(UserFactory(school=school, role="SCHOOL_ADMIN"))
    return school, direction, make_classroom(school, "CM2")


def invite(direction, classroom, email, phone="+237 677889900", **fields):
    """L'école inscrit un élève et demande un compte pour son tuteur."""
    contact = guardian(first_name="Clairette", email=email, phone=phone, create_account=True)
    data = {"first_name": "Junior", "last_name": "Talla", **fields}
    return create(direction, classroom, guardians=[contact], **data)


def link(user: User, student) -> None:
    """Relie un élève au compte comme si le parent avait déjà accepté."""
    access, _ = SchoolAccess.objects.get_or_create(user=user, school=student.school, role="PARENT")
    assert access.status == SchoolAccess.Status.ACCEPTED
    record = student.student_guardians.get().guardian
    record.user = user
    record.save()


def add_child_elsewhere(user: User, classroom, **fields):
    student = make_student(classroom, **fields)
    link(user, student)
    return student


def pending_request(client) -> dict:
    (request,) = client.get(SCHOOLS).json()["requests"]
    return request


def answer(client, request_id, action):
    return client.post(f"{REQUESTS}{request_id}/{action}/")
