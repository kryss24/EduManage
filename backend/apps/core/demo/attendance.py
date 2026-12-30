"""Présences de démonstration : une semaine d'appels, le matin et l'après-midi."""

from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from apps.accounts.models import User
from apps.attendance.models import Absence, Justification, Mark, RollCall
from apps.grades.api.gradebook import class_roster

from .context import DemoContext

FIRST_DAY = date(2026, 1, 12)  # un lundi
HALVES = [("Matin", time(7, 30), time(12), 240), ("Après-midi", time(13), time(15), 120)]


def seed_attendance(ctx: DemoContext, classrooms) -> None:
    """Sans tirage au hasard : les données créées ensuite ne changent pas."""
    head = User.objects.get(email=f"admin@{ctx.config['domain']}")
    for classroom in classrooms:
        pupils = class_roster(classroom)
        for offset in range(5):
            day = FIRST_DAY + timedelta(days=offset)
            for label, start, end, minutes in HALVES:
                roll_call = ctx.get_or_create(
                    RollCall,
                    "roll_calls",
                    {
                        "end_time": end,
                        "label": label,
                        "minutes": minutes,
                        "pupil_count": max(len(pupils), 1),
                        "done_by": head,
                    },
                    classroom=classroom,
                    date=day,
                    start_time=start,
                )
                if pupils and label == "Matin":
                    _seed_absence(ctx, roll_call, pupils[offset % len(pupils)], offset)
        if pupils:
            _seed_justifications(ctx, head, pupils)


def _seed_absence(ctx: DemoContext, roll_call: RollCall, pupil, offset: int) -> None:
    late = offset % 3 == 2
    values = {"status": Mark.LATE if late else Mark.ABSENT, "late_minutes": 15 if late else 0}
    ctx.get_or_create(Absence, "absences", values, roll_call=roll_call, student=pupil)


def _author(head: User, pupil, values: dict) -> User:
    if "from_parent" not in values:
        return head
    links = pupil.student_guardians.exclude(guardian__user=None).select_related("guardian__user")
    link = links.order_by("pk").first()
    return link.guardian.user if link else head


def _seed_justifications(ctx: DemoContext, head: User, pupils) -> None:
    """Le premier élève est justifié ; le motif du deuxième attend une réponse."""
    decided = datetime.combine(FIRST_DAY, time(16), tzinfo=ZoneInfo(ctx.school.timezone))
    accepted = {
        "reason": "Maladie",
        "status": Justification.Status.ACCEPTED,
        "decided_by": head,
        "decided_at": decided,
    }
    waiting = {"reason": "Rendez-vous médical", "from_parent": True}
    for offset, values in enumerate((accepted, waiting)):
        if offset < len(pupils):
            day = FIRST_DAY + timedelta(days=offset)
            ctx.get_or_create(
                Justification,
                "justifications",
                {**values, "end_date": day, "created_by": _author(head, pupils[offset], values)},
                student=pupils[offset],
                start_date=day,
            )
