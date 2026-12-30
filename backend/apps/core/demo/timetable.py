"""Emploi du temps de démonstration : une salle par classe, les six heures remplies."""

from datetime import date, time
from itertools import cycle, islice

from apps.accounts.models import User
from apps.scheduling.models import Period, Room, TimetableChange, TimetableEntry

from .context import DemoContext

PERIODS = [
    ("1re heure", 7, 30, 8, 30, False),
    ("2e heure", 8, 30, 9, 30, False),
    ("Récréation", 9, 30, 10, 0, True),
    ("3e heure", 10, 0, 11, 0, False),
    ("4e heure", 11, 0, 12, 0, False),
    ("Pause de midi", 12, 0, 13, 0, True),
    ("5e heure", 13, 0, 14, 0, False),
    ("6e heure", 14, 0, 15, 0, False),
]
WEEK = range(1, 6)
CANCELLED_ON = date(2026, 1, 13)  # un mardi


def _seed_periods(ctx: DemoContext) -> list[Period]:
    periods = [
        ctx.get_or_create(
            Period,
            "periods",
            {"name": name, "end_time": time(end, end_minute), "is_break": is_break},
            school=ctx.school,
            start_time=time(start, start_minute),
        )
        for name, start, start_minute, end, end_minute, is_break in PERIODS
    ]
    return [period for period in periods if not period.is_break]


def seed_timetable(ctx: DemoContext, year, classrooms) -> None:
    """Sans tirage au hasard : les données créées ensuite ne changent pas."""
    periods = _seed_periods(ctx)
    slots = [(day, period) for period in periods for day in WEEK]
    for number, classroom in enumerate(classrooms, start=1):
        room = ctx.get_or_create(
            Room, "rooms", {"capacity": 40}, school=ctx.school, name=f"Salle {number}"
        )
        subjects = classroom.subjects.select_related("teacher").order_by("name")
        for (day, period), subject in zip(slots, islice(cycle(subjects), len(slots)), strict=True):
            ctx.get_or_create(
                TimetableEntry,
                "timetable_entries",
                {
                    "academic_year": year,
                    "subject": subject,
                    "teacher": subject.teacher,
                    "room": room,
                },
                classroom=classroom,
                day=day,
                period=period,
            )
    head = User.objects.get(email=f"admin@{ctx.config['domain']}")
    entry = TimetableEntry.objects.filter(
        classroom=classrooms[0], day=CANCELLED_ON.isoweekday()
    ).first()
    ctx.get_or_create(
        TimetableChange,
        "timetable_changes",
        {"kind": TimetableChange.Kind.CANCELLED, "created_by": head},
        entry=entry,
        date=CANCELLED_ON,
    )
