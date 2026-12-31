"""Textes des alertes d'absence, dans l'application et sur le téléphone."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime

from django.utils.formats import date_format

from apps.academics.models import Student
from apps.academics.models.people import Gender
from apps.attendance.models import Mark

ASK_REASON = "Vous pouvez envoyer un motif à l'école."
CORRECTED = "L'école a corrigé l'appel."


def day_label(day: date) -> str:
    """« mercredi 13 janvier »."""
    return date_format(day, "l j F")


@dataclass(frozen=True)
class Moment:
    """La demi-journée d'un appel, vue d'aujourd'hui."""

    day: date
    afternoon: bool
    today: bool

    def __str__(self) -> str:
        if self.today:
            return f"{'cet après-midi' if self.afternoon else 'ce matin'}, {day_label(self.day)}"
        return f"{day_label(self.day)}, {"l'après-midi" if self.afternoon else 'le matin'}"


@dataclass(frozen=True)
class Text:
    title: str
    message: str
    phone: str


def _capital(text: str) -> str:
    return f"{text[0].upper()}{text[1:]}"


def alert_text(
    student: Student,
    status: str,
    late_minutes: int,
    moment: Moment,
    closed_at: datetime,
    *,
    corrected: bool,
    ask_reason: bool,
) -> Text:
    e = "e" if student.gender == Gender.FEMALE else ""
    name, day = student.first_name, _capital(str(moment))
    end = CORRECTED if corrected else ""
    if status == Mark.ABSENT:
        title = f"{name} est noté{e} absent{e}"
        message = f"{day}. {end or f'Appel terminé à {closed_at:%H:%M}.'}"
        phone = f"{title} {moment}. {ASK_REASON if ask_reason else end}"
    elif status == Mark.LATE:
        title = f"{name} est arrivé{e} en retard"
        message = f"{day}, {late_minutes} min de retard. {end}"
        phone = f"{title} {moment} : {late_minutes} min."
    else:
        title = f"{name} était bien présent{e}"
        message = f"{day}. {end}"
        phone = f"{title} {moment}. {end}"
    return Text(title[:120], message.strip(), phone.strip())
