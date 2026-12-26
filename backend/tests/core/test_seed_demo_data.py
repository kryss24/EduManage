from decimal import Decimal

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import override_settings

from apps.academics.models import Classroom, Student, Teacher
from apps.accounts.models import User
from apps.communications.children import children_of
from apps.communications.models import SchoolNotice
from apps.core.models import AuditLog
from apps.dashboards.api.admin_queries import admin_dashboard
from apps.finance.models import FeeConfig, Payment, Receipt, SalaryPayment
from apps.grades.models import ClassroomSequence, Grade, ReportCard
from apps.tenants.models import School, SchoolImage, SchoolSettings
from tests.factories import SchoolFactory

VALID_PASSWORD = "Edu-Manage-Demo-2026!"


@pytest.fixture
def seed_password(monkeypatch):
    monkeypatch.setenv("SEED_USER_PASSWORD", VALID_PASSWORD)
    return VALID_PASSWORD


@pytest.mark.django_db
class TestSeedDemoData:
    @override_settings(DEBUG=True)
    def test_creates_expected_quantities(self, seed_password):
        call_command("seed_demo_data")
        assert School.objects.filter(name__startswith="[DEMO]").count() == 2
        assert Student.objects.filter(school__name__startswith="[DEMO]").count() == 15 * 7 + 15 * 6

    @override_settings(DEBUG=True)
    def test_rerun_creates_no_duplicates(self, seed_password):
        call_command("seed_demo_data")
        before = Student.objects.count()
        call_command("seed_demo_data")
        after = Student.objects.count()
        assert before == after
        assert not Student.objects.filter(student_guardians__isnull=True).exists()
        for classroom in Classroom.objects.all():
            assert set(classroom.classroom_teachers.values_list("section", flat=True)) == {
                "FR",
                "EN",
            }
            assert classroom.subjects.exists()
        assert not Teacher.objects.filter(email="").exists()
        assert FeeConfig.objects.count() == Classroom.objects.count()
        for config in FeeConfig.objects.all():
            amounts = [item.amount for item in config.installments.all()]
            assert len(amounts) == 3 and sum(amounts) == config.total_amount
        # Paiements : un annulé par école, aucun créé deux fois.
        assert Payment.objects.count() == Receipt.objects.count() == 13 * 7 + 2
        assert Payment.objects.filter(status="CANCELLED").count() == 2
        # Salaires sur deux mois ; par école, un oubli et une annulation en février.
        teachers = Teacher.objects.count()
        paid = SalaryPayment.objects.filter(status="VALID")
        assert paid.filter(month="2026-01-01").count() == teachers
        assert paid.filter(month="2026-02-01").count() == teachers - 2
        assert SalaryPayment.objects.filter(status="CANCELLED").count() == 2
        # Séquences 1 et 2 notées, dans les bornes et la précision de chaque école.
        assert set(Grade.objects.values_list("sequence__number", flat=True)) == {1, 2}
        assert all(
            value % Decimal("0.5") == 0 for value in Grade.objects.values_list("value", flat=True)
        )
        # Par école : une classe publiée avec ses bulletins, une classe soumise.
        statuses = ClassroomSequence.objects.order_by("status").values_list("status", flat=True)
        assert list(statuses) == ["PUBLISHED", "PUBLISHED", "SUBMITTED", "SUBMITTED"]
        assert ReportCard.objects.count() == 30
        # Par école : un parent connu, ses deux enfants, une demande avec réponse
        # et une sans, un mot publié et un à valider.
        for parent in User.objects.filter(email__startswith="parent@"):
            assert children_of(parent).count() == 2
            categories = parent.notifications.values_list("category", flat=True)
            assert set(categories) == {"GRADES", "PAYMENT", "GENERAL"}
            assert parent.support_requests.count() == 3
        assert SchoolNotice.objects.count() == 4
        # Une école réglée, l'autre laissée aux valeurs par défaut.
        assert SchoolSettings.objects.get().school.name == "[DEMO] École Les Palmiers"
        logo = SchoolImage.objects.get()
        assert (logo.kind, logo.school.name) == ("logo", "[DEMO] École Les Palmiers")

    def test_refuses_without_password(self, monkeypatch):
        monkeypatch.delenv("SEED_USER_PASSWORD", raising=False)
        with override_settings(DEBUG=True), pytest.raises(CommandError):
            call_command("seed_demo_data")

    def test_refuses_with_placeholder_password(self, monkeypatch):
        monkeypatch.setenv("SEED_USER_PASSWORD", "CHANGE_ME_avant_de_lancer_le_seed")
        with override_settings(DEBUG=True), pytest.raises(CommandError):
            call_command("seed_demo_data")

    def test_refuses_with_weak_password(self, monkeypatch):
        monkeypatch.setenv("SEED_USER_PASSWORD", "1234")
        with override_settings(DEBUG=True), pytest.raises(CommandError):
            call_command("seed_demo_data")

    def test_refuses_when_debug_is_false(self, seed_password):
        with pytest.raises(CommandError):
            call_command("seed_demo_data")

    def test_force_bypasses_debug_check(self, seed_password):
        call_command("seed_demo_data", force=True)
        assert School.objects.filter(name__startswith="[DEMO]").exists()

    @override_settings(DEBUG=True)
    def test_reset_only_removes_demo_data(self, seed_password):
        real_school = SchoolFactory(name="École Réelle")
        call_command("seed_demo_data")
        call_command("seed_demo_data", reset=True)
        assert not School.objects.filter(name__startswith="[DEMO]").exists()
        assert School.objects.filter(pk=real_school.pk).exists()

    @override_settings(DEBUG=True)
    def test_dashboards_are_not_empty(self, seed_password):
        call_command("seed_demo_data")
        logged = AuditLog.objects.count()
        call_command("seed_demo_data")
        assert AuditLog.objects.count() == logged
        for school in School.objects.filter(name__startswith="[DEMO]"):
            data = admin_dashboard(school)
            assert data["school_average"] and data["tuition"]["recovery"].collected
            assert len(data["recent_activities"]) == 8
            assert "classe inconnue" not in str(data["recent_activities"])

    @override_settings(DEBUG=True)
    def test_no_data_leaks_between_the_two_schools(self, seed_password):
        call_command("seed_demo_data")
        school_a = School.objects.get(name="[DEMO] École Les Palmiers")
        school_b = School.objects.get(name="[DEMO] École Horizon")
        matricules_a = set(
            Student.objects.filter(school=school_a).values_list("matricule", flat=True)
        )
        matricules_b = set(
            Student.objects.filter(school=school_b).values_list("matricule", flat=True)
        )
        assert matricules_a.isdisjoint(matricules_b)
        assert all(m.startswith("DEMO-A-") for m in matricules_a)
        assert all(m.startswith("DEMO-B-") for m in matricules_b)
