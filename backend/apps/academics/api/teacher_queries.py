"""Chargement des enseignants avec leurs classes et leurs matières."""

from django.db.models import OuterRef, Prefetch, Subquery

from apps.academics.models import ClassroomTeacher, Subject
from apps.accounts.models import SchoolAccess, User
from apps.accounts.scoping import classrooms_visible_to


def with_teacher_details(queryset, user, school):
    """Précharge tout ce qu'affichent les serializers, en nombre fixe de requêtes.

    Les classes et matières d'un collègue se limitent à celles que
    l'utilisateur voit déjà.
    """
    classrooms = classrooms_visible_to(user, school)
    assignments = (
        ClassroomTeacher.objects.filter(classroom__in=classrooms)
        .select_related("classroom__academic_year")
        .order_by("-classroom__academic_year__start_date", "classroom__name")
    )
    subjects = (
        Subject.objects.filter(classroom__in=classrooms)
        .select_related("classroom", "teacher")
        .order_by("-classroom__academic_year__start_date", "classroom__name", "name")
    )
    # L'accès à cette école seulement : l'état du compte ailleurs ne la regarde pas.
    access = SchoolAccess.objects.filter(
        user=OuterRef("user"), school=OuterRef("school"), role=User.Role.TEACHER
    )
    queryset = queryset.annotate(shown_account_is_active=Subquery(access.values("is_active")[:1]))
    return queryset.prefetch_related(
        Prefetch("classroom_teachers", queryset=assignments, to_attr="shown_assignments"),
        Prefetch("subjects", queryset=subjects, to_attr="shown_subjects"),
    )
