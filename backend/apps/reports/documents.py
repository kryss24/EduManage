"""Contenu des documents : lu en base, puis confié à `apps.reports.pdf`."""

from __future__ import annotations

from django.utils import timezone
from rest_framework.exceptions import NotFound

from apps.academics.api.services.context import school_zone
from apps.academics.models import Classroom, Sequence, Student
from apps.attendance.summary import AttendanceTotals, class_totals
from apps.consents.photos import printable_photos
from apps.core.files import safe_name
from apps.finance.api.payment_serializers import ReceiptDetailSerializer
from apps.finance.models import Payment
from apps.finance.money import format_amount
from apps.grades.api.gradebook import Gradebook
from apps.grades.calculations import GradingPolicy, mean, rank_averages
from apps.grades.models import ReportCard
from apps.tenants.identity import printable_images
from apps.tenants.models import School
from apps.tenants.school_settings import get_school_settings

from .models import DocumentTemplate
from .pdf.base import Letterhead
from .pdf.receipt import ReceiptData, render_receipt
from .pdf.report_card import ReportCardData, SubjectLine, render_report_card
from .pdf.school_report_card import render_school_report_card
from .templates import used_version, version_layout

_DAY = "%d/%m/%Y"


def get_letterhead(school: School) -> Letterhead:
    """Deux requêtes : à lire une fois par document ou par export."""
    settings = get_school_settings(school)
    return Letterhead(
        name=school.name,
        city=school.city,
        address=settings.address,
        phone=settings.phone,
        head_name=settings.head_name,
        head_title=settings.head_title,
        images=printable_images(school),
    )


def _local(moment, school: School):
    return timezone.localtime(moment, school_zone(school))


def receipt_filename(payment: Payment) -> str:
    return f"recu-{safe_name(payment.receipt.number)}.pdf"


def receipt_pdf(payment: Payment) -> bytes:
    """`payment` vient de `payments_visible_to`. Mêmes valeurs que le reçu à l'écran."""
    school = payment.school
    settings = get_school_settings(school)
    shown = ReceiptDetailSerializer(payment, context={"settings": settings}).data
    paid_at = _local(payment.paid_at, school)
    cancelled_at = payment.cancelled_at and _local(payment.cancelled_at, school)
    data = ReceiptData(
        number=shown["receipt_number"],
        integrity_code=shown["integrity_code"],
        year_label=shown["academic_year_label"],
        paid_on=paid_at.strftime(_DAY),
        paid_time=paid_at.strftime("%H:%M"),
        student_name=shown["student_name"],
        matricule=shown["student_matricule"],
        classroom=shown["classroom_name"],
        installment=shown["installment_label"],
        amount=format_amount(payment.amount),
        amount_in_words=shown["amount_in_words"],
        method=payment.get_payment_method_display(),
        cashier=shown["recorded_by_name"],
        note=payment.note,
        footer=settings.receipt_footer,
        cancelled_on=cancelled_at.strftime(_DAY) if cancelled_at else "",
        cancelled_by=shown["cancelled_by_name"] or "",
        cancel_reason=payment.cancel_reason,
    )
    return render_receipt(data, get_letterhead(school))


def _render(data: ReportCardData, letterhead: Letterhead, layout) -> bytes:
    if layout is None:
        return render_report_card(data, letterhead)
    return render_school_report_card(data, letterhead, layout)


def _identity(student: Student, classroom: Classroom, sequence: Sequence) -> dict:
    return {
        "student_name": f"{student.first_name} {student.last_name}",
        "matricule": student.matricule,
        "classroom": classroom.name,
        "year_label": sequence.academic_year.label,
        "sequence": sequence.number,
        "trimester": sequence.trimester,
        # Celle du moment : un refus vaut aussi pour les bulletins déjà publiés.
        "photo": printable_photos([student.pk]).get(student.pk),
    }


def report_card_filename(student: Student, sequence: Sequence) -> str:
    return f"bulletin-{safe_name(student.matricule)}-seq{sequence.number}.pdf"


def published_cards():
    return ReportCard.objects.select_related(
        "school",
        "student",
        "classroom",
        "sequence__academic_year",
        "template_version__template",
    ).prefetch_related("lines")


def published_report_card_pdf(
    card: ReportCard, letterhead: Letterhead, layouts: dict | None = None
) -> bytes:
    """Résultats et modèle figés à la publication ; `card` vient de `published_cards`.

    `layouts`, partagé par les bulletins d'un export, évite de relire le même fond.
    """
    data = ReportCardData(
        **_identity(card.student, card.classroom, card.sequence),
        lines=[
            SubjectLine(
                line.subject_name,
                line.teacher_name,
                line.coefficient,
                line.value,
                line.class_average,
                line.appreciation,
            )
            for line in card.lines.all()
        ],
        average=card.average,
        class_average=card.class_average,
        rank=card.rank,
        class_size=card.class_size,
        appreciation=card.appreciation,
        pass_threshold=card.pass_threshold,
        published_on=_local(card.published_at, card.school).strftime(_DAY),
        attendance=None
        if card.absent_minutes is None
        else AttendanceTotals(card.absent_minutes, card.unjustified_minutes, card.late_count),
    )
    layout = version_layout(card.template_version, {} if layouts is None else layouts)
    return _render(data, letterhead, layout)


def preview_report_card_pdf(student: Student, classroom: Classroom, sequence: Sequence) -> bytes:
    """Résultats du moment, calculés comme le fera la publication."""
    school = classroom.school
    policy = GradingPolicy.from_settings(get_school_settings(school))
    book = Gradebook.load(classroom, sequence)
    averages = {pupil.id: book.student_average(pupil.id) for pupil in book.students}
    if student.id not in averages:
        raise NotFound("Cet élève ne fait plus partie de cette classe.")
    subjects = classroom.subjects.select_related("teacher").order_by("name")
    lines = []
    for subject in subjects:
        grade = book.grade(student.id, subject)
        average = book.progress(subject)["class_average"]
        lines.append(
            SubjectLine(
                subject.name,
                str(subject.teacher),
                subject.coefficient,
                grade and grade.value,
                average,
                policy.appreciation(grade.value) if grade else "",
            )
        )
    data = ReportCardData(
        **_identity(student, classroom, sequence),
        lines=lines,
        average=averages[student.id],
        class_average=mean(averages.values()),
        rank=rank_averages(averages)[student.id],
        class_size=len(averages),
        appreciation=policy.appreciation(averages[student.id]),
        pass_threshold=policy.pass_threshold,
        attendance=class_totals(
            classroom, sequence.start_date, sequence.end_date, [student.id]
        ).get(student.id),
    )
    version = used_version(school.pk, DocumentTemplate.Kind.REPORT_CARD)
    return _render(data, get_letterhead(school), version_layout(version, {}))
