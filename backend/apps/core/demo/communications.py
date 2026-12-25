"""Espace parent : un compte connu, des notifications, une demande et des mots."""

import datetime

from django.utils import timezone

from apps.academics.models import Guardian, Relationship, StudentGuardian
from apps.accounts.models import User
from apps.communications.models import (
    NoticeStatus,
    SchoolNotice,
    SupportMessage,
    SupportRequest,
)
from apps.communications.notifications import (
    notify_grades_published,
    notify_notice_published,
    notify_payment_recorded,
    notify_support_answered,
)
from apps.finance.models import Payment
from apps.grades.models import ClassroomSequence, WorkflowStatus

from .context import DemoContext
from .data import make_phone


def _seed_parent(ctx: DemoContext, students) -> User:
    """`parent@…` : deux enfants de la classe dont les notes sont publiées."""
    user = ctx.user("parent", User.Role.PARENT, "Claire", "Kamga")
    offset = {"A": 0, "B": 1000}[ctx.config["code"]]
    guardian = ctx.get_or_create(
        Guardian,
        "guardians",
        {"first_name": "Claire", "last_name": "Kamga", "user": user},
        school=ctx.school,
        phone=make_phone(offset + 900),
    )
    for student in students:
        ctx.get_or_create(
            StudentGuardian,
            "student_guardians",
            {"relationship": Relationship.TUTOR},
            student=student,
            guardian=guardian,
        )
    return user


def _seed_request(ctx: DemoContext, parent: User, subject: str, fields: dict, messages):
    """`messages` : couples (auteur, texte), du plus ancien au plus récent."""
    support = ctx.get_or_create(
        SupportRequest, "support_requests", fields, parent=parent, subject=subject
    )
    for author, body in messages:
        from_school = author != parent
        message = ctx.get_or_create(
            SupportMessage,
            "support_messages",
            {"author": author, "from_school": from_school},
            request=support,
            body=body,
        )
        if from_school:
            notify_support_answered(message)


def _seed_support(ctx: DemoContext, parent: User, student, director: User):
    """Une demande réglée, une qui attend le parent, une à traiter."""
    status, now = SupportRequest.Status, timezone.now()
    _seed_request(
        ctx,
        parent,
        "Horaires du mercredi",
        {
            "student": student,
            "status": status.RESOLVED,
            "parent_satisfied_at": now,
            "school_satisfied_at": now,
        },
        [
            (parent, "Bonjour, à quelle heure se termine la classe le mercredi ?"),
            (director, "Bonjour, la classe se termine à 12 h 30 le mercredi."),
            (parent, "Peut-il attendre son frère dans la cour jusqu'à 13 h ?"),
            (director, "Oui, un surveillant reste à l'école jusqu'à 13 h 15."),
        ],
    )
    _seed_request(
        ctx,
        parent,
        "Livre de lecture",
        {"student": student, "status": status.WAITING_PARENT, "school_satisfied_at": now},
        [
            (parent, "Bonjour, le livre de lecture demandé est introuvable en librairie."),
            (director, "Bonjour, il nous reste des exemplaires au secrétariat."),
        ],
    )
    _seed_request(
        ctx,
        parent,
        "Tenue de sport",
        {},
        [(parent, "Bonjour, où puis-je acheter la tenue de sport ?")],
    )


def _seed_notices(ctx: DemoContext, classroom, student, director: User):
    published = ctx.get_or_create(
        SchoolNotice,
        "school_notices",
        {
            "author": director,
            "status": NoticeStatus.PUBLISHED,
            "published_at": timezone.now(),
            "visible_until": timezone.now().date() + datetime.timedelta(days=90),
        },
        school=ctx.school,
        message="La réunion des parents aura lieu samedi à 9 h dans la cour de l'école.",
    )
    notify_notice_published(published)
    teacher = classroom.classroom_teachers.select_related("teacher__user").first().teacher
    ctx.get_or_create(
        SchoolNotice,
        "school_notices",
        {
            "author": teacher.user,
            "status": NoticeStatus.PENDING,
            "classroom": classroom,
            "student": student,
        },
        school=ctx.school,
        message="Votre enfant est venu ce matin sans son livre de lecture.",
    )


def seed_communications(ctx: DemoContext, classrooms, students):
    children = students[:2]  # inscrits dans la première classe, celle qui est publiée
    parent = _seed_parent(ctx, children)
    director = User.objects.get(email=f"admin@{ctx.config['domain']}")
    states = ClassroomSequence.objects.for_school(ctx.school)
    for state in states.filter(status=WorkflowStatus.PUBLISHED):
        notify_grades_published(state)
    for payment in Payment.objects.for_school(ctx.school).filter(
        student__in=children, status=Payment.Status.VALID
    ):
        notify_payment_recorded(payment)
    _seed_support(ctx, parent, children[0], director)
    _seed_notices(ctx, classrooms[0], children[0], director)
