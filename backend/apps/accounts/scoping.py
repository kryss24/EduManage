"""Restrictions de visibilité au sein d'une école.

Réutilisées par les permissions et par les futurs CRUD métier (élèves,
classes...). `school` doit être fourni explicitement pour un
`SUPER_ADMIN` (qui n'a pas d'école propre) : en pratique, le résultat de
`apps.core.tenancy.get_request_school(request)`. Pour les autres rôles,
`school` par défaut à `current_school(user)`.
"""

from django.db.models import Q

from apps.academics.models import (
    Classroom,
    ClassroomTeacher,
    Enrollment,
    Student,
    StudentGuardian,
    Teacher,
)
from apps.accounts.models import User
from apps.accounts.school_access import current_school


def classrooms_visible_to(user, school=None):
    school = school if school is not None else current_school(user)
    queryset = Classroom.objects.for_school(school)

    if user.role in (User.Role.SUPER_ADMIN, User.Role.SCHOOL_ADMIN):
        return queryset

    if user.role == User.Role.TEACHER:
        teacher_ids = Teacher.objects.filter(user=user, school=school).values_list("id", flat=True)
        classroom_ids = ClassroomTeacher.objects.filter(teacher_id__in=teacher_ids).values_list(
            "classroom_id", flat=True
        )
        return queryset.filter(id__in=classroom_ids)

    # PARENT et CASHIER : aucun accès aux classes (matrice "classrooms" = "-").
    return queryset.none()


def teachers_visible_to(user, school=None):
    """Un enseignant voit sa fiche et celles des collègues de ses classes."""
    school = school if school is not None else current_school(user)
    queryset = Teacher.objects.for_school(school)

    if user.role in (User.Role.SUPER_ADMIN, User.Role.SCHOOL_ADMIN):
        return queryset

    if user.role == User.Role.TEACHER:
        colleague_ids = ClassroomTeacher.objects.filter(
            classroom__in=classrooms_visible_to(user, school)
        ).values_list("teacher_id", flat=True)
        return queryset.filter(Q(user=user) | Q(id__in=colleague_ids))

    return queryset.none()


def students_visible_to(user, school=None):
    school = school if school is not None else current_school(user)
    queryset = Student.objects.for_school(school)

    if user.role in (User.Role.SUPER_ADMIN, User.Role.SCHOOL_ADMIN, User.Role.CASHIER):
        return queryset

    if user.role == User.Role.PARENT:
        student_ids = StudentGuardian.objects.filter(
            guardian__user=user, school=school
        ).values_list("student_id", flat=True)
        return queryset.filter(id__in=student_ids)

    if user.role == User.Role.TEACHER:
        classroom_ids = classrooms_visible_to(user, school).values_list("id", flat=True)
        student_ids = Enrollment.objects.filter(classroom_id__in=classroom_ids).values_list(
            "student_id", flat=True
        )
        return queryset.filter(id__in=student_ids)

    return queryset.none()
