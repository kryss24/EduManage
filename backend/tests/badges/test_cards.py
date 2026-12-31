"""Cartes d'élève : création, perte, nouvelle année, offre."""

import pytest

from apps.accounts.models import User
from apps.badges.models import PupilCard
from apps.core.models import AuditLog
from apps.tenants.models import School
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import AcademicYearFactory, UserFactory

from .badge_helpers import card, close, print_cards, pupils, refused, replace, scan_of, sheet

pytestmark = pytest.mark.django_db


def test_printing_puts_the_cards_in_service_once(direction, classroom, students, lessons):
    assert card(direction, students[0])["current"] is None
    codes = print_cards(direction, classroom, students)
    assert len(set(codes)) == 3
    assert print_cards(direction, classroom, students) == codes
    assert card(direction, students[0])["current"]["code"] == codes[0]


def test_a_lost_card_is_replaced_and_refused(direction, teacher, classroom, students, cards):
    response = replace(direction, students[0])
    assert response.status_code == 200
    body = response.json()
    assert body["current"]["code"] != cards[0]
    (old,) = body["previous"]
    assert (old["remark"], old["ended_on"]) == ("Perdue dans le bus", "2026-09-07")
    assert old["replaced_by"]
    listed = sheet(teacher, classroom).json()["pupils"]
    assert listed[0]["card_code"] == body["current"]["code"]
    rows = pupils(close(teacher, classroom, scans=[scan_of(cards[0], "07:40")]))
    assert (rows["Abena"]["read_at"], rows["Abena"]["without_card"]) == (None, True)
    assert "Perdue" not in str(AuditLog.objects.get(action="replace_pupil_card").metadata)


def test_no_card_nothing_to_replace(direction, students, lessons):
    refused(replace(direction, students[0]), "no_card")


def test_a_new_year_needs_a_new_card(direction, school, students, cards):
    old = PupilCard.objects.get(student=students[0]).academic_year
    old.is_active = False
    old.save()
    AcademicYearFactory(school=school, is_active=True, label="2027-2028")
    body = card(direction, students[0])
    assert body["current"] is None
    (row,) = body["previous"]
    assert (row["remark"], row["ended_on"]) == ("Nouvelle année", str(old.end_date))


def test_the_starter_plan_has_no_card_to_scan(direction, school, classroom, students, cards):
    school.plan = School.Plan.STARTER
    school.save()
    PupilCard.objects.all().delete()
    print_cards(direction, classroom)
    assert not PupilCard.objects.exists()
    assert card(direction, students[0])["active"] is False
    refused(replace(direction, students[0]), "plan_feature_unavailable", 403)


def test_only_the_direction_reads_a_card(auth_client, school, teacher, students, cards):
    cashier = auth_client(UserFactory(school=school, role=User.Role.CASHIER))
    for client in (teacher, cashier):
        assert client.get(f"/api/badges/students/{students[0].pk}/").status_code == 403
        assert replace(client, students[0]).status_code == 403


def test_another_school_sees_nothing(auth_client, students, cards):
    stranger = auth_client(UserFactory())
    assert stranger.get(f"/api/badges/students/{students[0].pk}/").status_code == 404


def test_a_pupil_created_by_mistake_is_deleted_with_the_card(direction, school, lessons):
    classroom = make_classroom(school, name="CP2")
    student = make_student(classroom)
    print_cards(direction, classroom)
    assert direction.delete(f"/api/students/{student.pk}/").status_code == 204
    assert not PupilCard.objects.exists()
