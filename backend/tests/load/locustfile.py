"""Une école en pleine journée : surtout des parents, puis des enseignants.

Lancement : voir docs/performance.md. Chaque utilisateur simulé attend entre deux
actions, comme une personne qui lit l'écran.
"""

import os
import random
import uuid

from locust import HttpUser, between, task

PASSWORD = os.environ.get("SEED_USER_PASSWORD", "")
DOMAIN = "charge.example.test"
PARENTS = int(os.environ.get("LOAD_PARENTS", 60))
CLASSROOMS = int(os.environ.get("LOAD_CLASSROOMS", 15))


class SchoolUser(HttpUser):
    abstract = True
    wait_time = between(3, 9)
    email = ""

    def on_start(self):
        response = self.client.post(
            "/api/auth/login/",
            json={"email": f"{self.email}@{DOMAIN}", "password": PASSWORD},
            headers={"Origin": "http://localhost:3000"},
            name="connexion",
        )
        response.raise_for_status()
        self.client.headers["Authorization"] = f"Bearer {response.json()['access']}"
        self.prepare()

    def prepare(self):
        """Ce que l'interface charge à l'ouverture."""


class Parent(SchoolUser):
    weight = 13

    @property
    def email(self):
        return f"parent{random.randint(1, PARENTS)}"

    def prepare(self):
        body = self.client.get("/api/parent/children/", name="parent : enfants").json()
        self.children = [row["student_id"] for row in body["results"]]

    def _child(self, page, name):
        child = random.choice(self.children)
        self.client.get(f"/api/parent/children/{child}/{page}/", name=name)

    @task(3)
    def overview(self):
        self._child("overview", "parent : synthèse")

    @task(4)
    def results(self):
        self._child("results", "parent : résultats")

    @task(2)
    def tuition(self):
        self._child("tuition", "parent : pension")

    @task(2)
    def notifications(self):
        self.client.get("/api/parent/notifications/", name="parent : notifications")


class Teacher(SchoolUser):
    weight = 5

    def prepare(self):
        sequences = self.client.get("/api/academics/sequences/", name="séquences").json()
        # Les cinq premières sont publiées, donc verrouillées.
        self.sequence = max(sequences["results"], key=lambda item: item["number"])["id"]
        body = self.client.get(
            "/api/grades/subject-statuses/",
            params={"sequence": self.sequence},
            name="matières et statuts",
        ).json()
        self.subjects = [row["subject"] for row in body["results"] if row["can_edit"]]

    @property
    def email(self):
        return f"enseignant{random.randint(1, CLASSROOMS)}.{random.choice(['fr', 'en'])}"

    @task(2)
    def dashboard(self):
        self.client.get("/api/dashboards/teacher/", name="tableau de bord enseignant")

    @task(3)
    def students(self):
        self.client.get("/api/students/", name="liste d'élèves")

    @task(4)
    def grades(self):
        """Ouvre une grille, puis enregistre la classe entière."""
        params = {"subject": random.choice(self.subjects), "sequence": self.sequence}
        grid = self.client.get("/api/grades/grid/", params=params, name="grille : lecture").json()
        lines = [
            {
                "student": row["student"],
                "value": random.randint(0, 80) / 4,
                "base_updated_at": row["updated_at"],
            }
            for row in grid["rows"]
        ]
        self.client.put(
            "/api/grades/grid/",
            json={**params, "grades": lines, "detect_conflicts": True},
            headers={"Idempotency-Key": str(uuid.uuid4())},
            name="grille : enregistrement",
        )


class Cashier(SchoolUser):
    weight = 1
    email = "caisse"

    def prepare(self):
        body = self.client.get("/api/payments/students/", name="élèves à encaisser").json()
        self.students = [row["student"] for row in body["results"]]

    @task(3)
    def pay(self):
        """Petits montants, pour ne pas solder les tranches pendant la mesure."""
        student = random.choice(self.students)
        status = self.client.get(
            f"/api/payments/students/{student}/status/", name="situation d'un élève"
        ).json()
        due = [item for item in status["installments"] if item["remaining_amount"] >= 100]
        if due:
            self.client.post(
                "/api/payments/",
                json={
                    "student": student,
                    "installment": due[0]["id"],
                    "amount": 100,
                    "payment_method": "CASH",
                },
                headers={"Idempotency-Key": str(uuid.uuid4())},
                name="paiement",
            )

    @task(1)
    def payments(self):
        self.client.get("/api/payments/", name="liste des paiements")


class Director(SchoolUser):
    weight = 1
    email = "direction"

    def prepare(self):
        cards = self.client.get("/api/report-cards/", name="liste des bulletins").json()
        self.cards = [(card["student"], card["sequence"]) for card in cards["results"]]

    @task(3)
    def dashboard(self):
        self.client.get("/api/dashboards/admin/", name="tableau de bord direction")

    @task(3)
    def students(self):
        self.client.get("/api/students/", params={"search": "Nom1"}, name="recherche d'élève")

    @task(1)
    def report_card(self):
        student, sequence = random.choice(self.cards)
        self.client.get(
            f"/api/students/{student}/report-card.pdf",
            params={"sequence": sequence},
            name="bulletin PDF",
        )
