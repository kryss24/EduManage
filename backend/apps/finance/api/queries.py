"""Classes et pensions visibles, avec leur effectif."""

from django.db.models import Count, F, Q

from apps.academics.models import Classroom
from apps.academics.visibility import parent_enrollments
from apps.accounts.models import User
from apps.accounts.scoping import students_visible_to
from apps.finance.models import FeeConfig


def fee_classrooms_visible_to(user, school):
    """Classes dont l'utilisateur peut lire la pension.

    Distinct de `classrooms_visible_to` : le caissier et le parent n'ont pas
    accès aux classes elles-mêmes, seulement à leur pension.
    """
    queryset = Classroom.objects.for_school(school)
    if user.role in (User.Role.SUPER_ADMIN, User.Role.SCHOOL_ADMIN, User.Role.CASHIER):
        return queryset
    if user.role == User.Role.PARENT:
        children = students_visible_to(user, school)
        enrollments = parent_enrollments().filter(student__in=children)
        return queryset.filter(id__in=enrollments.values("classroom_id"))
    return queryset.none()


def with_fee_details(classrooms):
    """Classes avec leur pension et leur nombre d'élèves actifs."""
    return (
        classrooms.select_related("academic_year", "level", "fee_config")
        .prefetch_related("fee_config__installments")
        .annotate(
            students_count=Count(
                "enrollments", filter=Q(enrollments__student__is_active=True), distinct=True
            )
        )
    )


def fee_configs(classrooms):
    """Pensions de ces classes, prêtes pour le serializer."""
    return (
        FeeConfig.objects.filter(classroom__in=classrooms)
        .select_related("classroom__academic_year", "classroom__level")
        .prefetch_related("installments")
        .annotate(
            classroom_name=F("classroom__name"),
            students_count=Count(
                "classroom__enrollments",
                filter=Q(classroom__enrollments__student__is_active=True),
                distinct=True,
            ),
        )
    )
