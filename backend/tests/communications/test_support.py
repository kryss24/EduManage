"""Demandes d'assistance."""

import uuid

import pytest
from django.core.exceptions import ValidationError
from django.db import IntegrityError
from django.utils import timezone
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.communications.models import Notification, SupportMessage, SupportRequest
from apps.core.models import AuditLog
from tests.academics.student_helpers import make_classroom, make_student
from tests.factories import SchoolFactory

from .helpers import MESSAGES, NOTIFICATIONS, SUPPORT, ask, listed, set_settings

pytestmark = pytest.mark.django_db


def say(client, support_id, body="À midi.", url=SUPPORT, **fields):
    return client.post(f"{url}{support_id}/messages/", {"body": body, **fields}, format="json")


def agree(client, support_id, url=SUPPORT):
    return client.post(f"{url}{support_id}/resolve/")


def titles():
    return list(Notification.objects.order_by("created_at").values_list("title", flat=True))


def test_the_whole_exchange_until_both_agree(parent, direction, child, parent_user):
    response = ask(parent, student=str(child.id))
    assert response.status_code == 201
    created = response.json()
    assert created["status"] == "WAITING_SCHOOL"
    assert created["student_name"] == f"{child.first_name} {child.last_name}"
    support = created["id"]

    row = direction.get(SUPPORT).json()["results"][0]
    assert (row["id"], row["parent_name"]) == (support, parent_user.get_full_name())
    assert row["last_message"].startswith("À quelle heure")
    answered = say(direction, support)
    assert (answered.status_code, answered.json()["status"]) == (200, "WAITING_PARENT")
    assert answered.json()["messages"][1]["author_name"]

    # Le parent n'est pas satisfait : l'échange continue sur la même demande.
    again = say(parent, support, "Et le mercredi ?", url=MESSAGES).json()
    assert again["status"] == "WAITING_SCHOOL"
    say(direction, support, "À midi aussi.")
    assert agree(parent, support, MESSAGES).json()["status"] == "WAITING_SCHOOL"
    assert agree(direction, support).json()["status"] == "RESOLVED"

    mine = parent.get(f"{MESSAGES}{support}/").json()
    assert mine["parent_satisfied_at"] and mine["school_satisfied_at"]
    assert [(m["from_school"], m["body"]) for m in mine["messages"]] == [
        (False, "À quelle heure finit la classe ?"),
        (True, "À midi."),
        (False, "Et le mercredi ?"),
        (True, "À midi aussi."),
    ]
    assert "author_name" not in mine["messages"][1]


def test_notifications_and_audit_keep_no_text(parent, direction):
    support = ask(parent).json()["id"]
    say(direction, support)
    agree(direction, support)
    agree(direction, support)  # redonner son accord ne change rien
    assert titles() == ["Réponse de l'école", "Votre demande est-elle réglée ?"]
    rows = parent.get(NOTIFICATIONS).json()["results"]
    assert {row["link"] for row in rows} == {f"/parent/support?request={support}"}
    assert all("midi" not in row["message"] for row in rows)
    logs = AuditLog.objects.filter(entity_type="SupportRequest").order_by("created_at")
    assert [log.action for log in logs] == [
        "create_support_request",
        "write_support_message",
        "resolve_support_request",
    ]
    assert all("midi" not in str(log.metadata) for log in logs)


def test_one_party_alone_never_closes(parent, direction):
    first, second = ask(parent).json()["id"], ask(parent).json()["id"]
    alone = agree(direction, first).json()
    assert (alone["status"], alone["parent_satisfied_at"]) == ("WAITING_PARENT", None)
    alone = agree(parent, second, MESSAGES).json()
    assert (alone["status"], alone["school_satisfied_at"]) == ("WAITING_SCHOOL", None)


def test_a_new_message_withdraws_the_agreement_of_the_other(parent, direction):
    support = ask(parent).json()["id"]
    agree(direction, support)
    thread = say(parent, support, "Pas encore.", url=MESSAGES).json()
    assert (thread["status"], thread["school_satisfied_at"]) == ("WAITING_SCHOOL", None)
    # Même avec l'accord de l'auteur : l'autre doit d'abord lire le message.
    agree(parent, support, MESSAGES)
    thread = say(direction, support, "C'est fait.", resolved=True).json()
    assert (thread["status"], thread["parent_satisfied_at"]) == ("WAITING_PARENT", None)
    assert agree(parent, support, MESSAGES).json()["status"] == "RESOLVED"


def test_nothing_changes_once_resolved(parent, direction):
    support = ask(parent).json()["id"]
    agree(direction, support)
    agree(parent, support, MESSAGES)
    for response in (
        say(direction, support),
        agree(direction, support),
        say(parent, support, url=MESSAGES),
        agree(parent, support, MESSAGES),
    ):
        assert (response.status_code, response.json()["code"]) == (409, "support_request_resolved")
    assert SupportMessage.objects.count() == 1


def test_a_parent_cannot_touch_the_request_of_another(parent, other_parent):
    support = ask(other_parent).json()["id"]
    assert parent.get(f"{MESSAGES}{support}/").status_code == 404
    assert say(parent, support, url=MESSAGES).status_code == 404
    assert agree(parent, support, MESSAGES).status_code == 404
    assert SupportRequest.objects.get().status == "WAITING_SCHOOL"


def test_a_parent_sees_only_own_requests(parent, other_parent, students):
    mine = ask(parent).json()["id"]
    theirs = ask(other_parent).json()["id"]
    assert listed(parent, MESSAGES) == [mine]
    assert listed(other_parent, MESSAGES) == [theirs]
    assert ask(parent, student=str(students[1].id)).status_code == 404
    assert SupportRequest.objects.count() == 2


def test_messages_disabled_by_the_school(parent, school):
    support = ask(parent).json()["id"]
    set_settings(school, parents_can_write=False)
    for response in (ask(parent), say(parent, support, url=MESSAGES)):
        assert (response.status_code, response.json()["code"]) == (403, "parent_messages_disabled")
    assert agree(parent, support, MESSAGES).status_code == 200
    assert len(listed(parent, MESSAGES)) == 1  # les anciennes restent lisibles


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("subject", ""),
        ("subject", "ab"),
        ("subject", "x" * 121),
        ("description", "abcd"),
        ("description", "x" * 2001),
        ("description", "bon\x00jour"),
        ("student", "1' OR '1'='1"),
    ],
)
def test_limits(parent, field, value):
    response = ask(parent, **{field: value})
    assert (response.status_code, list(response.json())) == (400, [field])
    assert not SupportRequest.objects.exists()


def test_message_limits(parent, direction):
    support = ask(parent).json()["id"]
    for text in ("", "   ", "x" * 2001):
        assert say(direction, support, text).status_code == 400
        assert say(parent, support, text, url=MESSAGES).status_code == 400


def test_forged_fields_are_ignored(parent, parent_user):
    other = SchoolFactory()
    assert ask(parent, school=str(other.id)).status_code == 400
    response = ask(
        parent,
        status="RESOLVED",
        parent=str(other.id),
        school_satisfied_at="2026-01-01T00:00:00Z",
    )
    support = SupportRequest.objects.get(pk=response.json()["id"])
    assert (support.status, support.school_satisfied_at) == ("WAITING_SCHOOL", None)
    assert (support.school, support.parent) == (parent_user.school, parent_user)
    say(parent, support.id, url=MESSAGES, from_school=True, author=str(other.id))
    message = support.messages.last()
    assert (message.from_school, message.author) == (False, parent_user)


def test_text_is_stored_raw_and_sent_as_json(parent, direction):
    """Ni HTML interprété, ni échappement double : l'affichage s'en charge."""
    text = "<script>alert(1)</script> & 'ok'; DROP TABLE users;--"
    ask(parent, description=text)
    response = direction.get(SUPPORT)
    assert response.json()["results"][0]["last_message"] == text
    assert response["Content-Type"] == "application/json"
    assert response["X-Content-Type-Options"] == "nosniff"


def test_school_filters(parent, other_parent, direction, child, django_assert_max_num_queries):
    first = ask(parent, student=str(child.id), subject="Cantine").json()["id"]
    second = ask(other_parent).json()["id"]
    say(direction, first)
    assert listed(direction, SUPPORT, status="WAITING_SCHOOL") == [second]
    assert listed(direction, SUPPORT, student=str(child.id)) == [first]
    assert listed(direction, SUPPORT, search="cantine") == [first]
    assert listed(direction, SUPPORT, search="' OR 1=1 --") == []
    assert listed(direction, SUPPORT, ordering="created_at") == [first, second]
    # Élève d'une autre école ou inconnu : même réponse.
    elsewhere = make_student(make_classroom(SchoolFactory()))
    for unknown in (elsewhere.id, uuid.uuid4()):
        assert listed(direction, SUPPORT, student=str(unknown)) == []
    for params in ({"ordering": "parent__password"}, {"status": "X"}, {"student": "x"}):
        assert direction.get(SUPPORT, params).status_code == 400
    # Les paramètres de liste n'influent pas sur une demande précise.
    assert direction.get(f"{SUPPORT}{first}/", {"status": "RESOLVED"}).status_code == 200
    for _ in range(5):
        ask(parent)
    with django_assert_max_num_queries(4):
        assert direction.get(SUPPORT).json()["count"] == 7
    for _ in range(5):
        say(direction, first)
    with django_assert_max_num_queries(5):
        assert len(direction.get(f"{SUPPORT}{first}/").json()["messages"]) == 7


RATES = {"support_request": "2/hour", "support_message": "1/hour"}


def test_writing_is_throttled(parent, other_parent, monkeypatch):
    monkeypatch.setattr(APIView, "throttle_classes", [ScopedRateThrottle])
    monkeypatch.setattr(ScopedRateThrottle, "THROTTLE_RATES", RATES)
    assert [ask(parent).status_code for _ in range(3)] == [201, 201, 429]
    support = parent.get(MESSAGES).json()["results"][0]["id"]  # la lecture ne l'est pas
    codes = [say(parent, support, url=MESSAGES).status_code for _ in range(2)]
    assert codes == [200, 429]
    assert agree(parent, support, MESSAGES).status_code == 200
    assert ask(other_parent).status_code == 201


def test_model_refuses_another_school(parent_user):
    with pytest.raises(ValidationError):
        SupportRequest.objects.create(school=SchoolFactory(), parent=parent_user, subject="abc")
    assert str(SupportRequest(subject="Cantine")) == "Cantine"
    assert str(SupportMessage(body="Bonjour")) == "Bonjour"


def test_the_database_refuses_a_resolution_by_one_party(parent):
    support = ask(parent).json()["id"]
    with pytest.raises(IntegrityError):
        SupportRequest.objects.filter(pk=support).update(
            status="RESOLVED", school_satisfied_at=timezone.now()
        )
