"""Demandes d'école adressées à un compte, telles que son titulaire les voit."""

from __future__ import annotations

from collections import defaultdict

from apps.academics.models import StudentGuardian
from apps.accounts.models import User
from apps.accounts.school_access import pending_accesses
from apps.core.rls import AdminReason, admin_context


@admin_context(AdminReason.SCHOOL_ACCESS)
def school_requests(user: User, role: str | None = None) -> list[dict]:
    """Prénom et initiale des élèves pour un parent : son nom entier attend l'accord."""
    accesses = list(pending_accesses(user, role).select_related("school"))
    as_parent = [access.school_id for access in accesses if access.role == User.Role.PARENT]
    links = StudentGuardian.objects.filter(
        guardian__user=user, school__in=as_parent
    ).select_related("student")
    names = defaultdict(list)
    for link in links.order_by("student__first_name", "id"):
        names[link.school_id].append(f"{link.student.first_name} {link.student.last_name[:1]}.")
    return [
        {
            "id": access.pk,
            "role": access.role,
            "school_name": access.school.name,
            "student_names": names[access.school_id] if access.role == User.Role.PARENT else [],
            "created_at": access.created_at,
        }
        for access in accesses
    ]
