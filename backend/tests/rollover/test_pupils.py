"""Passage des élèves : règle de l'école, puis décisions de la direction."""

import pytest

from apps.academics.models import AcademicYear, Classroom
from tests.factories import EnrollmentFactory
from tests.finance.payment_helpers import make_config

from .helpers import URL, class_of, create, decide, marked, pupils, save, start


def outcome(client, plan, student):
    for classroom in pupils(client, plan)["classrooms"]:
        view = client.get(f"{URL}{plan['id']}/pupils/", {"classroom": classroom["id"]}).json()
        for row in view["students"]:
            if row["student"] == str(student.pk):
                return row
    return None


def test_the_rule_of_the_school(direction, classes):
    good, weak = marked(classes["CP1 B"], 12), marked(classes["CP1 B"], "9.99")
    partial, leaver = marked(classes["CP1 A"], 18, sequences=4), marked(classes["CM2"], 11)
    plan = start(direction)
    found = [outcome(direction, plan, p)["outcome"] for p in (good, weak, partial, leaver)]
    assert found == ["ADMITTED", "REPEATS", "UNDECIDED", "LEAVES"]
    create(direction, plan)
    assert [class_of(p) for p in (good, weak, partial, leaver)] == ["CP2 B", "CP1 B", None, None]
    leaver.refresh_from_db()
    assert leaver.is_active  # son dossier reste


def test_case_by_case_answers_leave_pupils_undecided(direction, classes):
    weak, leaver = marked(classes["CP1 A"], 8), marked(classes["CM2"], 11)
    owing = marked(classes["CP2 A"], 15)
    make_config(classes["CP2 A"])
    plan = start(direction)
    save(direction, plan, below="DECIDE", last_level="DECIDE", unpaid="HOLD")
    rows = [outcome(direction, plan, p) for p in (weak, leaver, owing)]
    assert {row["outcome"] for row in rows} == {"UNDECIDED"}
    assert rows[2]["debt"] == 150_000


@pytest.mark.parametrize(("spread", "counts"), [("BALANCE", [2, 2]), ("GROUPS", [4, 0])])
def test_several_classes_per_level(direction, classes, spread, counts):
    for _ in range(4):
        marked(classes["CP1 A"], 15)
    plan = start(direction)
    save(direction, plan, spread=spread)
    targets = {t["name"]: t["pupils_count"] for t in pupils(direction, plan)["targets"]}
    assert [targets["CP2 A"], targets["CP2 B"]] == counts


def test_a_pupil_under_the_average_passes_with_a_reason(direction, classes):
    weak = marked(classes["CP1 A"], 9)
    plan, target = start(direction), str(classes["CP2 A"].pk)
    assert "reason" in decide(direction, plan, weak, "ADMITTED", target).json()
    wrong = decide(direction, plan, weak, "REPEATS", target)
    assert "target" in wrong.json()
    assert decide(direction, plan, weak, "ADMITTED", target, "Maladie").status_code == 204
    create(direction, plan)
    assert class_of(weak) == "CP2 A"
    again = decide(direction, plan, weak, "LEAVES")
    assert again.json()["code"] == "already_enrolled"


def test_a_decision_can_be_undone(direction, classes):
    good = marked(classes["CP1 A"], 15)
    plan = start(direction)
    decide(direction, plan, good, "LEAVES")
    assert outcome(direction, plan, good)["is_custom"]
    assert direction.delete(f"{URL}{plan['id']}/pupils/{good.pk}/").status_code == 204
    assert outcome(direction, plan, good)["outcome"] == "ADMITTED"


def test_a_removed_class_sends_its_pupils_back_to_the_direction(direction, classes):
    repeats, comes = marked(classes["CP2 B"], 8), marked(classes["CP1 B"], 15)
    plan = start(direction)
    decide(direction, plan, comes, "ADMITTED", str(classes["CP2 B"].pk))
    rows = plan["answers"]["classes"]
    next(row for row in rows if row["name"] == "CP2 B")["kept"] = False
    save(direction, plan, classes=rows)
    found = [outcome(direction, plan, pupil)["outcome"] for pupil in (repeats, comes)]
    assert found == ["UNDECIDED", "UNDECIDED"]


def test_pupils_can_be_enrolled_later(direction, classes):
    good, waiting = marked(classes["CP1 A"], 15), marked(classes["CP1 A"], 15, sequences=3)
    plan = start(direction)
    save(direction, plan, promotion="LATER")
    create(direction, plan)
    assert class_of(good) is None
    listed = direction.get(URL).json()
    assert listed["results"][0]["waiting_count"] == 2
    assert sorted(row["students_count"] for row in listed["years"]) == [0, 2]
    enroll = f"{URL}{plan['id']}/enroll/"
    assert direction.post(enroll).json()["enrolled"] == 1
    room = Classroom.objects.get(academic_year__label="2027-2028", name="CP2 B")
    decide(direction, plan, waiting, "ADMITTED", str(room.pk))
    assert direction.post(enroll).json()["enrolled"] == 1
    assert (class_of(good), class_of(waiting)) == ("CP2 A", "CP2 B")
    assert direction.post(enroll).json()["enrolled"] == 0


def test_rules_still_change_once_the_year_exists(direction, classes):
    weak = marked(classes["CP1 A"], 9)
    plan = start(direction)
    save(direction, plan, promotion="LATER")
    create(direction, plan)
    assert save(direction, plan, label="Autre").json()["code"] == "year_already_created"
    assert save(direction, plan, pass_average=8.5).status_code == 200
    assert outcome(direction, plan, weak)["outcome"] == "ADMITTED"


def test_a_year_made_by_hand_also_receives_pupils(direction, year, classes):
    weak, good = marked(classes["CP1 A"], 8), marked(classes["CP1 A"], 15)
    moved = marked(classes["CP1 B"], 15)
    later = AcademicYear.objects.create(
        school=year.school, label="2027-2028", start_date="2027-09-01", end_date="2028-06-30"
    )
    rooms = {
        name: Classroom.objects.create(
            school=year.school, academic_year=later, level=classes[name].level, name=name
        )
        for name in ("CP1 A", "CP2 A", "CP2 B")
    }
    EnrollmentFactory(student=moved, classroom=rooms["CP2 A"])
    plan = start(direction, year=str(later.pk))
    assert start(direction, year=str(later.pk))["id"] == plan["id"]
    assert outcome(direction, plan, moved)["is_enrolled"]
    direction.post(f"{URL}{plan['id']}/enroll/")
    assert [class_of(p) for p in (weak, good, moved)] == ["CP1 A", "CP2 A", "CP2 A"]
