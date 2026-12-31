"""Arrivées de démonstration : les matins de la semaine du 12 janvier."""

from datetime import time, timedelta

from apps.accounts.models import User
from apps.checkins.models import Arrival, CheckIn, CheckInCorrection
from apps.scheduling.models import TimetableEntry

from .attendance import FIRST_DAY
from .context import DemoContext

ARRIVALS = [time(7, 26), time(7, 24), time(7, 49), time(7, 29), time(7, 21)]


def seed_check_ins(ctx: DemoContext) -> None:
    """Sans tirage au hasard. Le lundi du premier enseignant est noté par la direction."""
    head = User.objects.get(email=f"admin@{ctx.config['domain']}")
    mornings = TimetableEntry.objects.filter(
        school=ctx.school, period__start_time=time(7, 30)
    ).select_related("teacher", "room")
    for rank, entry in enumerate(mornings.order_by("day", "classroom__name")):
        arrived = ARRIVALS[rank % len(ARRIVALS)]
        values = {
            "end_time": time(12),
            "label": "Matin",
            "expected_room": entry.room.name,
            "scanned_room": entry.room.name,
            "status": Arrival.PRESENT,
            "arrived_at": arrived,
            "late_minutes": 19 if arrived == time(7, 49) else 0,
        }
        noted = {"noted_by": head, "reason": "Téléphone déchargé", "scanned_room": ""}
        row = ctx.get_or_create(
            CheckIn,
            "check_ins",
            values if rank else {**values, **noted},
            teacher=entry.teacher,
            date=FIRST_DAY + timedelta(days=entry.day - 1),
            start_time=time(7, 30),
        )
        if not rank:
            ctx.get_or_create(
                CheckInCorrection,
                "check_in_corrections",
                {
                    "new_status": row.status,
                    "new_time": row.arrived_at,
                    "reason": row.reason,
                    "corrected_by": head,
                },
                check_in=row,
            )
