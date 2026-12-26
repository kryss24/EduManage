"""Comptes parents concernés par un élève, une classe ou toute l'école."""

from __future__ import annotations

from collections import defaultdict
from uuid import UUID

from apps.academics.models import Enrollment, StudentGuardian
from apps.accounts.school_access import active_accounts
from apps.tenants.models import School


def parents_by_student(school: School, student_ids=None) -> dict[UUID, set[UUID]]:
    """Élève → comptes parents actifs, qui ont accepté cette école."""
    links = StudentGuardian.objects.for_school(school).filter(
        guardian__user__in=active_accounts(school), guardian__user__is_active=True
    )
    if student_ids is not None:
        links = links.filter(student__in=student_ids)
    parents = defaultdict(set)
    for student_id, user_id in links.values_list("student_id", "guardian__user_id"):
        parents[student_id].add(user_id)
    return parents


def current_enrollments(school: School):
    """Inscriptions de l'année active, sans les élèves partis."""
    return Enrollment.objects.for_school(school).filter(
        academic_year__is_active=True, student__is_active=True
    )


class Audience:
    """Destinataires des mots d'une école, chargés en deux requêtes."""

    def __init__(self, school: School):
        self._parents = parents_by_student(school)
        self._classroom_of = dict(
            current_enrollments(school).values_list("student_id", "classroom_id")
        )

    def of(self, notice) -> set[UUID]:
        if notice.student_id:
            return set(self._parents.get(notice.student_id, ()))
        return {
            user_id
            for student_id, classroom_id in self._classroom_of.items()
            if notice.classroom_id in (None, classroom_id)
            for user_id in self._parents.get(student_id, ())
        }
