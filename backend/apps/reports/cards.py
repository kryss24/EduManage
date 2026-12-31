"""Cartes d'élève : élèves d'une classe et contenu de chaque carte."""

from __future__ import annotations

from rest_framework.exceptions import ValidationError

from apps.academics.models import Classroom, Enrollment
from apps.badges.cards import codes_to_print
from apps.consents.photos import printable_photos
from apps.core.files import safe_name

from .documents import get_letterhead
from .models import DocumentTemplate
from .pdf.base import Letterhead
from .pdf.student_card import STANDARD_CARD, SheetOptions, render_cards
from .pdf.zones import Content
from .templates import used_version, version_layout


def card_content(
    student, classroom: str, year: str, school: Letterhead, photo=None, code: str = ""
) -> Content:
    images = {**school.images, "photo": photo}
    return Content(
        {
            "student_name": f"{student.first_name} {student.last_name}",
            "matricule": student.matricule,
            "classroom": classroom,
            "birth_date": student.birth_date.strftime("%d/%m/%Y"),
            "school_name": school.name,
            "school_contact": school.contact or school.city,
            "year": year,
            "head_name": school.head_name,
            "qr_code": code,
        },
        {kind: data for kind, data in images.items() if data},
    )


def cards_filename(classroom: Classroom) -> str:
    return f"cartes-{safe_name(classroom.name)}.pdf"


def cards_pdf(classroom: Classroom, wanted: list | None, options: SheetOptions):
    """`(PDF, nombre de cartes)`. `wanted` vide : toute la classe."""
    enrollments = (
        Enrollment.objects.filter(classroom=classroom, student__is_active=True)
        .select_related("student")
        .order_by("student__last_name", "student__first_name", "student_id")
    )
    if wanted:
        enrollments = enrollments.filter(student__in=wanted)
    students = [enrollment.student for enrollment in enrollments]
    if wanted and len(students) != len(set(wanted)):
        raise ValidationError({"students": ["Un élève ne fait pas partie de cette classe."]})
    if not students:
        raise ValidationError({"classroom": ["Cette classe n'a aucun élève."]})
    school = get_letterhead(classroom.school)
    photos = printable_photos([student.pk for student in students])
    year = classroom.academic_year.label
    codes = codes_to_print(classroom, students)
    contents = [
        card_content(
            student,
            classroom.name,
            year,
            school,
            photos.get(student.pk),
            codes.get(student.pk, ""),
        )
        for student in students
    ]
    version = used_version(classroom.school_id, DocumentTemplate.Kind.STUDENT_CARD)
    layout = version_layout(version, {}) or STANDARD_CARD
    title = f"Cartes d'élève {classroom.name}"
    return render_cards(layout, contents, options, title), len(contents)
