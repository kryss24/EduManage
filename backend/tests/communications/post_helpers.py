"""Une personne, plusieurs postes : accès donnés comme si elle avait déjà accepté."""

from apps.accounts.models import SchoolAccess, User
from tests.conftest import TRUSTED_ORIGIN

SPACES = "/api/spaces/"
ME = "/api/auth/me/"
POST_REQUESTS = "/api/post-requests/"
USERS = "/api/users/"


def give(user: User, school, *roles: str) -> None:
    for role in roles:
        SchoolAccess.objects.create(user=user, school=school, role=role)


def at(role: str, school=None) -> dict:
    """En-têtes du poste ouvert à l'écran."""
    headers = {"X-Space": role, "Origin": TRUSTED_ORIGIN}
    return headers | ({"X-School-Id": str(school.pk)} if school else {})


def propose(client, email: str, role: str = "CASHIER", **fields):
    data = {"email": email, "first_name": "Marc", "last_name": "Ondoa", "role": role, **fields}
    return client.post(USERS, data, format="json")


def set_role(client, user: User, role: str, action: str, **kwargs):
    return client.post(f"{USERS}{user.pk}/roles/{role}/{action}/", **kwargs)
