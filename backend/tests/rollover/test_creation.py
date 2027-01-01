"""L'assistant : réponses proposées, reprise, contrôles et création."""

import datetime

import pytest

from apps.academics.models import AcademicYear, Classroom, Subject
from apps.finance.models import FeeConfig
from apps.rollover.models import VacantPost, YearPlan
from apps.scheduling.models import Period, TimetableEntry
from tests.factories import TeacherFactory, UserFactory
from tests.finance.payment_helpers import make_config

from .helpers import URL, class_of, create, marked, save, start


@pytest.fixture
def lesson(school, year, classes, french):
    period = Period.objects.create(school=school, name="P1", start_time="08:00", end_time="09:00")
    return TimetableEntry.objects.create(
        school=school,
        academic_year=year,
        classroom=classes["CP1 A"],
        subject=Subject.objects.get(name="Lecture"),
        teacher=french,
        day=1,
        period=period,
    )


def test_the_recommended_answers_recreate_the_year(direction, classes, lesson, french):
    make_config(classes["CP1 A"])
    plan = start(direction)
    assert plan["answers"]["label"] == "2027-2028" and plan["blockers"] == []
    assert AcademicYear.objects.count() == 1  # rien avant la création

    done = create(direction, plan)
    assert done.status_code == 201 and not done.json()["is_active"]
    year = AcademicYear.objects.get(label="2027-2028")
    assert (year.start_date, year.sequences.count()) == (datetime.date(2027, 9, 1), 6)
    assert set(year.classrooms.values_list("name", flat=True)) == set(classes)
    subject = Subject.objects.get(classroom__academic_year=year)
    assert (subject.name, subject.coefficient, subject.teacher) == ("Lecture", 3, french)
    assert TimetableEntry.objects.get(academic_year=year).subject == subject
    config = FeeConfig.objects.get(academic_year=year)
    assert config.total_amount == 150_000
    assert config.installments.first().due_date == datetime.date(2027, 9, 15)
    assert create(direction, plan).json()["code"] == "year_already_created"


def test_a_vacant_post_keeps_subjects_and_lessons_for_the_next_teacher(
    direction, school, classes, lesson, french
):
    french.is_active = False
    french.save()
    plan = start(direction)
    assert plan["inactive_teachers"] == [str(french)]
    create(direction, plan)
    room = Classroom.objects.get(academic_year__label="2027-2028", name="CP1 A")
    assert not room.subjects.exists()
    params = {"academic_year": str(room.academic_year_id)}
    post = direction.get("/api/vacant-posts/", params).json()["results"][0]
    assert (post["section"], post["subjects_count"], post["lessons_count"]) == ("FR", 1, 1)

    newcomer = TeacherFactory(school=school)
    url = f"/api/classrooms/{room.pk}/teachers/"
    assert direction.post(url, {"teacher": str(newcomer.pk)}, format="json").status_code == 201
    assert room.subjects.get().teacher == newcomer
    assert room.timetable_entries.get().teacher == newcomer
    assert not VacantPost.objects.exists()


def test_a_draft_is_saved_resumed_and_abandoned(direction, classes):
    plan = start(direction)
    assert direction.post(URL).json()["code"] == "plan_already_started"
    body = {"step": 3, "answers": {"label": "2027/28"}}
    direction.patch(f"{URL}{plan['id']}/", body, format="json")
    row = direction.get(URL).json()["results"][0]
    assert (row["label"], row["step"], row["year"]) == ("2027/28", 3, None)
    assert direction.delete(f"{URL}{plan['id']}/").status_code == 204
    assert not YearPlan.objects.exists() and AcademicYear.objects.count() == 1


def test_an_impossible_answer_names_its_step_and_creates_nothing(direction, classes):
    make_config(classes["CP1 A"])
    plan = start(direction)
    rows = plan["answers"]["classes"]
    rows[1]["name"] = rows[0]["name"].lower()
    save(direction, plan, classes=rows, start_date="2027-05-01", shift_due_dates=False)
    refused = create(direction, plan).json()
    assert refused["code"] == "plan_not_ready"
    assert [item["step"] for item in refused["blockers"]] == [1, 2, 4]
    assert AcademicYear.objects.count() == 1


@pytest.mark.parametrize(
    ("unit", "value", "total"), [("PERCENT", 5, 157_500), ("AMOUNT", 10_000, 160_000)]
)
def test_a_fee_rise_is_split_like_last_year(direction, classes, unit, value, total):
    make_config(classes["CP1 A"])
    plan = start(direction)
    save(direction, plan, fees="RAISE", raise_unit=unit, raise_value=value)
    assert create(direction, plan).status_code == 201
    config = FeeConfig.objects.get(academic_year__label="2027-2028")
    amounts = list(config.installments.values_list("amount", flat=True))
    assert (config.total_amount, sum(amounts)) == (total, total)


def test_a_full_class_stops_the_creation(direction, classes):
    pupils = [marked(classes["CP1 A"], 15) for _ in range(2)]
    plan = start(direction)
    rows = plan["answers"]["classes"]
    target = next(row for row in rows if row["name"] == "CP2 A")
    target["capacity"] = 1
    shown = save(direction, plan, classes=rows).json()
    assert shown["blockers"] == [{"step": 5, "message": "CP2 A : 2 élèves pour 1 places."}]
    assert create(direction, plan).status_code == 409
    target["capacity"] = 2
    save(direction, plan, classes=rows)
    assert create(direction, plan).status_code == 201
    assert [class_of(pupil) for pupil in pupils] == ["CP2 A", "CP2 A"]


def test_answers_from_another_school_are_refused(direction, classes):
    plan = start(direction)
    rows = plan["answers"]["posts"]
    rows[0]["teacher"] = str(TeacherFactory().pk)
    assert save(direction, plan, posts=rows).status_code == 400


def test_only_the_direction_prepares_a_year(auth_client, school, year):
    for role in ("TEACHER", "CASHIER", "PARENT"):
        client = auth_client(UserFactory(school=school, role=role))
        assert client.get(URL).status_code == client.post(URL).status_code == 403


def test_next_year_already_there(direction, year):
    later = AcademicYear.objects.create(
        school=year.school, label="Autre", start_date="2027-09-01", end_date="2028-06-30"
    )
    assert direction.post(URL).json()["code"] == "next_year_exists"
    plan = start(direction, year=str(later.pk))
    assert (plan["year"], plan["blockers"]) == (str(later.pk), [])
