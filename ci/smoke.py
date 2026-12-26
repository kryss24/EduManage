"""L'application fonctionne-t-elle sur cette base ? Vraie connexion, puis lectures.

À lancer depuis le dossier `backend` à essayer, sur une base remplie par
`seed_demo_data` avec le même SEED_USER_PASSWORD.
"""

import os
import sys

sys.path.insert(0, os.getcwd())

import django

django.setup()

from rest_framework.test import APIClient  # noqa: E402

from apps.accounts.models import User  # noqa: E402

PAGES = {
    "SCHOOL_ADMIN": [
        "/api/students/",
        "/api/teachers/",
        "/api/academics/classrooms/",
        "/api/payments/",
        "/api/fees/overview/",
        "/api/dashboards/admin/",
        "/api/school-settings/",
    ],
    "TEACHER": ["/api/dashboards/teacher/", "/api/academics/classrooms/"],
    "CASHIER": ["/api/payments/", "/api/reports/unpaid/"],
    "PARENT": ["/api/parent/children/", "/api/payments/"],
}


def main() -> int:
    failures = 0
    for role, pages in PAGES.items():
        user = User.objects.filter(role=role, school__name__startswith="[DEMO]").first()
        client = APIClient()
        credentials = {"email": user.email, "password": os.environ["SEED_USER_PASSWORD"]}
        login = client.post("/api/auth/login/", credentials, format="json")
        if login.status_code != 200:
            print(f"::error::Connexion {role} : {login.status_code}")
            failures += 1
            continue
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.json()['access']}")
        for page in pages:
            status = client.get(page).status_code
            if status != 200:
                print(f"::error::{role} {page} : {status}")
                failures += 1
    print(f"{sum(map(len, PAGES.values()))} pages lues, {failures} échec(s)")
    return bool(failures)


sys.exit(main())
