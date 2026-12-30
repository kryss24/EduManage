"""Contenu des tableaux d'honneur à imprimer."""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal

from rest_framework.exceptions import ValidationError

from apps.academics.api.services.context import school_today
from apps.academics.models import Classroom
from apps.consents.photos import printable_photos
from apps.core.exceptions import BusinessError
from apps.core.files import safe_name
from apps.grades.api.honor_roll_services import get_honor_roll
from apps.grades.honor_roll import class_standings, honored
from apps.grades.models import HonorPeriod

from .documents import get_letterhead
from .models import DocumentTemplate
from .pdf.base import Letterhead
from .pdf.honor_roll import render_honor_rolls
from .pdf.report_card import number, rank_label
from .pdf.zones import Content
from .templates import used_version, version_layout


@dataclass(frozen=True)
class HonoredPupil:
    name: str
    matricule: str
    classroom: str
    year: str
    average: Decimal
    rank: int
    class_size: int
    period: HonorPeriod
    teachers: str
    issued_on: str
    photo: bytes | None = None


def honor_content(pupil: HonoredPupil, school: Letterhead) -> Content:
    images = {**school.images, "photo": pupil.photo}
    average = f"{number(pupil.average)} / 20"
    place = f"{school.city}, le" if school.city else "Le"
    return Content(
        {
            "student_name": pupil.name,
            "matricule": pupil.matricule,
            "classroom": pupil.classroom,
            "year": pupil.year,
            "average": average,
            "rank": rank_label(pupil.rank, pupil.class_size),
            "period": pupil.period.label,
            "issued_on": f"{place} {pupil.issued_on}",
            "teacher_signature": pupil.teachers,
            "school_name": school.name,
            "head_name": school.head_name,
            # Phrases du document d'EduManage, qu'une école ne place pas.
            "classroom_line": f"Classe de {pupil.classroom}",
            "year_line": f"Année scolaire {pupil.year}",
            "mention": f"pour sa moyenne de {average} {pupil.period.in_a_sentence}",
        },
        {kind: data for kind, data in images.items() if data},
    )


def honor_rolls_filename(classroom: Classroom, period: str) -> str:
    return f"tableaux-honneur-{safe_name(classroom.name)}-{period.lower()}.pdf"


def honor_rolls_pdf(classroom: Classroom, period: str, wanted: list | None) -> tuple[bytes, int]:
    """`(PDF, nombre de tableaux)`, une page par élève. `wanted` vide : toute la liste."""
    roll = get_honor_roll(classroom, period)
    period = HonorPeriod(period)
    standings = class_standings(classroom, period)
    removed = set(roll.removals.values_list("student", flat=True))
    pupils = [s for s in honored(standings, roll.min_average) if s.student.pk not in removed]
    if wanted:
        chosen = [standing for standing in pupils if standing.student.pk in wanted]
        if len(chosen) != len(set(wanted)):
            raise ValidationError({"students": ["Un élève n'est pas au tableau d'honneur."]})
        pupils = chosen
    if not pupils:
        raise BusinessError("Aucun élève n'est au tableau d'honneur.", code="empty_honor_roll")
    school = get_letterhead(classroom.school)
    photos = printable_photos([standing.student.pk for standing in pupils])
    assigned = classroom.classroom_teachers.select_related("teacher").order_by("section")
    shared = {
        "classroom": classroom.name,
        "year": classroom.academic_year.label,
        "class_size": len(standings),
        "period": period,
        "teachers": ", ".join(str(item.teacher) for item in assigned),
        "issued_on": school_today(classroom.school).strftime("%d/%m/%Y"),
    }
    contents = [
        honor_content(
            HonoredPupil(
                name=f"{standing.student.first_name} {standing.student.last_name}",
                matricule=standing.student.matricule,
                average=standing.average,
                rank=standing.rank,
                photo=photos.get(standing.student.pk),
                **shared,
            ),
            school,
        )
        for standing in pupils
    ]
    version = used_version(classroom.school_id, DocumentTemplate.Kind.HONOR_ROLL)
    title = f"Tableaux d'honneur {classroom.name}"
    return render_honor_rolls(contents, version_layout(version, {}), title), len(contents)
