"""Lecture et enregistrement des accords d'un parent."""

from __future__ import annotations

from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.academics.models import Student
from apps.academics.photo_storage import photo_storage
from apps.communications.children import children_of, list_children
from apps.consents.models import PhotoConsent, TermsAcceptance
from apps.consents.photos import latest_choices
from apps.core.audit import record_audit
from apps.core.exceptions import BusinessError

# À augmenter avec le texte de `frontend/src/features/legal/TermsPage.tsx`.
TERMS_VERSION = "1"


def read_consents(user) -> dict:
    accepted = user.terms_acceptances.first()
    students = [child.student for child in list_children(user)]
    answers = latest_choices([student.pk for student in students], user=user)
    choices = dict(answers.values_list("student", "choice"))
    return {
        "terms_version": TERMS_VERSION,
        "accepted_version": accepted and accepted.version,
        "accepted_at": accepted and accepted.created_at,
        "children": [
            {
                "student_id": student.pk,
                "first_name": student.first_name,
                "photo_consent": choices.get(student.pk),
            }
            for student in students
        ],
    }


def _accept(user, version: str) -> None:
    if version != TERMS_VERSION:
        raise BusinessError(
            "Les conditions ont changé : relisez-les avant d'accepter.", code="terms_outdated"
        )
    TermsAcceptance.objects.get_or_create(user=user, version=version)


def _answer(user, choices: dict, request) -> None:
    # Le même verrou que l'envoi d'une photo : elle ne peut pas arriver après un refus.
    ids = children_of(user).filter(pk__in=choices).values_list("pk", flat=True)
    students = list(Student.objects.select_for_update().filter(pk__in=list(ids)).order_by("pk"))
    if len(students) != len(choices):
        raise ValidationError({"photo_consents": ["Élève introuvable parmi vos enfants."]})
    known = dict(latest_choices(choices, user=user).values_list("student", "choice"))
    for student in students:
        choice = choices[student.pk]
        if known.get(student.pk) == choice:
            continue
        PhotoConsent.objects.create(
            school=student.school, student=student, user=user, choice=choice
        )
        refused = choice == PhotoConsent.Choice.REFUSED
        deleted = refused and photo_storage.delete(student)
        record_audit(
            request,
            "photo_consent",
            "Student",
            student.pk,
            {"choice": choice, "photo_deleted": deleted},
            school=student.school,
        )


@transaction.atomic
def save_consents(user, data: dict, request) -> dict:
    if "accepted_version" in data:
        _accept(user, data["accepted_version"])
    if data.get("photo_consents"):
        _answer(user, data["photo_consents"], request)
    return read_consents(user)
