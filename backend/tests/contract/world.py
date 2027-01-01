"""Deux écoles de démonstration, leurs identifiants et un compte par rôle."""

from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import timedelta

from django.apps import apps
from django.core.signals import request_finished, request_started
from django.db import close_old_connections, connection, transaction
from rest_framework.test import APIClient

from apps.academics import models as academics
from apps.accounts.models import User
from apps.alerts.models import PushDevice
from apps.attendance.models import Absence, Justification, RollCall
from apps.checkins.models import CheckIn
from apps.checks.models import Finding
from apps.checks.runner import check_school
from apps.communications import models as communications
from apps.core.demo.attendance import FIRST_DAY
from apps.core.demo.seed import seed_demo_data
from apps.finance import models as finance
from apps.grades import models as grades
from apps.payroll.models import TeachingHour
from apps.platform.models import Licence
from apps.reports.models import DocumentTemplate, ExportJob, TemplatePage
from apps.rollover.draft import default_answers
from apps.rollover.models import YearPlan
from apps.scheduling.models import Period, Room, TimetableChange, TimetableEntry
from apps.tenants.models import School
from tests.conftest import login
from tests.factories import SuperAdminFactory
from tests.reports.template_helpers import REPORT_ZONES, blank_image

PASSWORD = "Contrat-de-test-2026"
SAMPLE = 6
ZONE_DEFAULTS = {"side": "front", "bold": False, "align": "left", "color": "#032b61"}
ZONE_DEFAULTS |= {"header": True, "borders": True, "row_height": 7}

# Nom d'un champ ou d'un paramètre de requête : la table où prendre ses valeurs.
FIELDS = {
    "academic_year": academics.AcademicYear,
    "classroom": academics.Classroom,
    "classroom_id": academics.Classroom,
    "classroom_ids": academics.Classroom,
    "source_classroom": academics.Classroom,
    "target_classrooms": academics.Classroom,
    "level": academics.Level,
    "sequence": academics.Sequence,
    "student": academics.Student,
    "students": academics.Student,
    "student_id": academics.Student,
    "subject": academics.Subject,
    "teacher": academics.Teacher,
    "teacher_id": academics.Teacher,
    "guardian_id": academics.Guardian,
    "assignment_id": academics.ClassroomTeacher,
    "installment": finance.FeeInstallment,
    "parent": User,
    "entry": TimetableEntry,
    "period": Period,
    "new_period": Period,
    "room": Room,
    "new_room": Room,
    "substitute": academics.Teacher,
    "hours": TeachingHour,
}
# Début d'une route : la table de son `{id}`.
PATHS = {
    "/api/badges/students/": academics.Student,
    "/api/check-ins/room-codes/": Room,
    "/api/check-ins/teachers/": academics.Teacher,
    "/api/attendance/absences/": Absence,
    "/api/attendance/justifications/": Justification,
    "/api/attendance/roll-calls/": RollCall,
    "/api/academics/classrooms/": academics.Classroom,
    "/api/academics/levels/": academics.Level,
    "/api/academics/sequences/": academics.Sequence,
    "/api/academics/years/": academics.AcademicYear,
    "/api/checks/": Finding,
    "/api/parent/alerts/devices/": PushDevice,
    "/api/document-templates/": DocumentTemplate,
    "/api/documents/exports/": ExportJob,
    "/api/fees/configs/": finance.FeeConfig,
    "/api/guardians/": academics.Guardian,
    "/api/licences/": Licence,
    "/api/parent/notifications/": communications.Notification,
    "/api/parent/support-requests/": communications.SupportRequest,
    "/api/payments/": finance.Payment,
    "/api/payroll/corrections/": TeachingHour,
    "/api/payroll/teachers/": academics.Teacher,
    "/api/report-cards/": grades.ReportCard,
    "/api/salaries/payments/": finance.SalaryPayment,
    "/api/school-notices/": communications.SchoolNotice,
    "/api/schools/": School,
    "/api/students/": academics.Student,
    "/api/year-plans/": YearPlan,
    "/api/subjects/": academics.Subject,
    "/api/support-requests/": communications.SupportRequest,
    "/api/teachers/": academics.Teacher,
    "/api/timetable/changes/": TimetableChange,
    "/api/timetable/entries/": TimetableEntry,
    "/api/users/": User,
}


@contextmanager
def undone():
    """Annule la requête, et garde la connexion que sa fin fermerait."""
    signals = (request_started, request_finished)
    for signal in signals:
        signal.disconnect(close_old_connections)
    try:
        with transaction.atomic():
            yield
            transaction.set_rollback(True)
    finally:
        for signal in signals:
            signal.connect(close_old_connections)


@dataclass
class World:
    school: School
    other: School
    users: dict
    foreign_ids: frozenset = field(default_factory=frozenset)

    def headers(self, role: str) -> dict:
        """Connexion réelle, comme l'interface."""
        response = login(APIClient(), self.users[role].email, PASSWORD)
        headers = {"Authorization": f"Bearer {response.json()['access']}"}
        if role == User.Role.SUPER_ADMIN:
            headers["X-School-Id"] = str(self.school.pk)
        return headers

    def ids(self, model) -> list[str]:
        """Quelques identifiants de l'école, puis un de l'autre."""
        if model is School:
            return [str(self.school.pk), str(self.other.pk)]
        rows = model.objects.order_by("created_at" if model is not User else "date_joined", "pk")
        if not any(f.name == "school" for f in model._meta.fields):
            return [str(pk) for pk in rows.values_list("pk", flat=True)[:SAMPLE]]
        own = rows.filter(school=self.school).values_list("pk", flat=True)
        foreign = rows.filter(school=self.other).values_list("pk", flat=True)[:1]
        # Le début et la fin : les objets récents ont souvent un autre statut.
        chosen = [*own[: SAMPLE // 2], *own.reverse()[: SAMPLE // 2], *foreign]
        return [str(pk) for pk in dict.fromkeys(chosen)]


def _ids_of(school: School) -> frozenset:
    models = [m for m in apps.get_models() if any(f.name == "school" for f in m._meta.fields)]
    rows = (pk for m in models for pk in m.objects.filter(school=school).values_list("pk"))
    return frozenset({str(school.pk), *(str(pk) for (pk,) in rows)})


def _create_templates(school: School) -> None:
    """Un bulletin prêt à servir, une carte et un tableau d'honneur encore vides."""
    paper = {
        "report_card": (210, 297, REPORT_ZONES),
        "student_card": (85.6, 54, []),
        "honor_roll": (297, 210, []),
    }
    for kind, (width, height, zones) in paper.items():
        zones = [{**ZONE_DEFAULTS, **zone} for zone in zones]
        template = DocumentTemplate.objects.create(
            school=school, kind=kind, name=kind, width=width, height=height, zones=zones
        )
        image = blank_image((50, 50), "JPEG")
        TemplatePage.objects.create(
            school=school,
            template=template,
            side="front",
            data=image,
            byte_size=len(image),
            sha256="0" * 64,
        )


def _create_honor_rolls(school: School) -> None:
    """Une liste par séquence publiée, où tous les élèves figurent."""
    published = grades.ClassroomSequence.objects.filter(school=school, status="PUBLISHED")
    for state in published.select_related("sequence"):
        grades.HonorRoll.objects.create(
            school=school,
            classroom=state.classroom,
            period=f"S{state.sequence.number}",
            min_average=0,
        )


def _create_findings(school: School) -> None:
    """Les contrôles sont en Premium : des salles et des heures douteuses dans la semaine."""
    school.plan = School.Plan.PREMIUM
    school.save()
    CheckIn.objects.filter(school=school, date=FIRST_DAY + timedelta(days=1)).update(
        wrong_room=True, doubt="CLOCK"
    )
    RollCall.objects.filter(school=school, date=FIRST_DAY).update(doubt="LATE")
    check_school(school, [FIRST_DAY, FIRST_DAY + timedelta(days=1)])


def _create_hours(school: School) -> None:
    """Un vacataire et ses cours de la semaine ; les autres restent permanents."""
    lesson = TimetableEntry.objects.filter(school=school).order_by("created_at").first()
    teacher = lesson.teacher
    teacher.contract_type, teacher.hourly_rate = "HOURLY", 1500
    teacher.save()
    for entry in teacher.timetable_entries.select_related("period", "subject", "classroom"):
        TeachingHour.objects.create(
            school=school,
            teacher=teacher,
            classroom=entry.classroom,
            date=FIRST_DAY + timedelta(days=entry.day - 1),
            start_time=entry.period.start_time,
            end_time=entry.period.end_time,
            minutes=60,
            subject_name=entry.subject.name,
            classroom_name=entry.classroom.name,
            status="PENDING",
        )


def _create_phones(school: School) -> None:
    for user in User.objects.filter(school=school, role=User.Role.PARENT):
        PushDevice.objects.create(
            user=user,
            endpoint=f"https://fcm.googleapis.com/{user.pk}",
            fingerprint=user.pk.hex,
            name="Téléphone Android",
        )


def _create_plan(school: School) -> None:
    source = academics.AcademicYear.objects.get(school=school, is_active=True)
    YearPlan.objects.create(
        school=school,
        source_year=source,
        answers=default_answers(source),
        created_by=User.objects.filter(school=school).first(),
    )


def create_world() -> World:
    seed_demo_data(PASSWORD)
    with connection.cursor() as cursor:
        # Sans statistiques, PostgreSQL choisit de très mauvais plans. Nos tables
        # seulement : les catalogues communs resteraient verrouillés pour les autres bases.
        tables = connection.introspection.django_table_names(only_existing=True)
        cursor.execute(f"ANALYZE {', '.join(tables)}")
    school, other = School.objects.order_by("created_at")
    for owner in (school, other):
        _create_templates(owner)
        _create_honor_rolls(owner)
        _create_findings(owner)
        _create_hours(owner)
        _create_phones(owner)
        _create_plan(owner)
    staff = User.objects.filter(school=school, is_active=True).order_by("date_joined")
    guardians = academics.StudentGuardian.objects.filter(school=school)
    users = {
        User.Role.SCHOOL_ADMIN: staff.filter(role=User.Role.SCHOOL_ADMIN).first(),
        User.Role.CASHIER: staff.filter(role=User.Role.CASHIER).first(),
        User.Role.TEACHER: staff.filter(teacher_profiles__subjects__isnull=False).first(),
        User.Role.PARENT: staff.filter(guardian_profiles__in=guardians.values("guardian")).first(),
        User.Role.SUPER_ADMIN: SuperAdminFactory(password=PASSWORD),
    }
    return World(school, other, users, _ids_of(other))
