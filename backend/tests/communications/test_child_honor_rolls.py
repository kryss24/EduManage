"""Ce que le parent voit des tableaux d'honneur de son enfant."""

from .helpers import of_child, set_settings

APPLY, REMOVE = "/api/honor-rolls/apply/", "/api/honor-rolls/remove/"


def seen(client, child):
    response = of_child(client, child, "results")
    assert response.status_code == 200, response.content
    return response.json()["honor_rolls"]


def create_roll(direction, classroom, minimum):
    set_settings(classroom.school, honor_roll_frequency="SEQUENCE", honor_roll_min_average=minimum)
    sent = {"classroom": str(classroom.id), "period": "S1"}
    assert direction.post(APPLY, sent, format="json").status_code == 200


def test_only_a_child_on_the_honor_roll(
    parent, other_parent, direction, classroom, students, published
):
    abena, biyong, _ = students
    assert seen(parent, abena) == []
    create_roll(direction, classroom, 14)
    assert seen(parent, abena) == []
    (honor,) = seen(other_parent, biyong)
    year = classroom.academic_year
    assert honor == {
        "period": "S1",
        "period_label": "Séquence 1",
        "sequence_numbers": [1],
        "academic_year": str(year.id),
        "academic_year_label": year.label,
        "classroom_name": classroom.name,
        "average": 15.0,
    }


def test_a_removal_is_never_told_to_the_parent(parent, direction, classroom, child, published):
    create_roll(direction, classroom, 12)
    assert len(seen(parent, child)) == 1
    sent = {"classroom": str(classroom.id), "period": "S1", "student": str(child.id)}
    direction.post(REMOVE, {**sent, "reason": "Conduite"}, format="json")
    response = of_child(parent, child, "results")
    assert response.json()["honor_rolls"] == [] and "Conduite" not in response.content.decode()
