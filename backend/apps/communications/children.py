"""Seule porte vers les données d'un enfant dans l'espace parent.

Les routes `/api/parent/*` n'atteignent un élève que par `children_of` : le
lien tuteur → élève du compte connecté décide, jamais un identifiant reçu.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field

from rest_framework.exceptions import NotFound

from apps.academics.models import ClassroomTeacher, Enrollment, Student, StudentGuardian
from apps.accounts.models import User
from apps.accounts.school_access import linked_schools
from apps.tenants.models import School
from apps.tenants.plans import limits_for


def parent_schools(user: User) -> list[School]:
    """Écoles de ce parent dont l'offre comprend l'espace parent."""
    if user.role != User.Role.PARENT:
        return []
    return [school for school in linked_schools(user) if limits_for(school).parent_space]


def children_of(user: User):
    """Élèves rattachés à ce parent, toutes écoles réunies ; aucun pour tout autre rôle."""
    schools = parent_schools(user)
    links = StudentGuardian.objects.filter(guardian__user=user, school__in=schools)
    return Student.objects.filter(school__in=schools, id__in=links.values("student"))


@dataclass
class Child:
    """Un enfant et sa classe de l'année active, sinon de la plus récente."""

    student: Student
    enrollment: Enrollment | None = None
    teachers: dict[str, str] = field(default_factory=dict)  # section → nom

    @property
    def classroom(self):
        return self.enrollment and self.enrollment.classroom

    @property
    def year(self):
        return self.enrollment and self.enrollment.academic_year


def load_children(students) -> list[Child]:
    """Enfants dans l'ordre reçu, en trois requêtes quel que soit leur nombre."""
    children = [Child(student) for student in students.select_related("school")]
    enrollments = (
        Enrollment.objects.filter(student__in=[child.student.id for child in children])
        .select_related("classroom", "academic_year")
        .order_by("-academic_year__is_active", "-academic_year__start_date")
    )
    latest = {}
    for enrollment in enrollments:
        latest.setdefault(enrollment.student_id, enrollment)
    teachers = defaultdict(dict)
    links = ClassroomTeacher.objects.filter(
        classroom__in={enrollment.classroom_id for enrollment in latest.values()}
    ).select_related("teacher")
    for link in links:
        teachers[link.classroom_id][link.section] = str(link.teacher)
    for child in children:
        child.enrollment = latest.get(child.student.id)
        if child.enrollment:
            child.teachers = teachers[child.enrollment.classroom_id]
    return children


def list_children(user: User) -> list[Child]:
    return load_children(children_of(user).order_by("first_name", "last_name", "id"))


def get_child_student(user: User, student_id) -> Student:
    """404 aussi pour l'enfant d'une autre famille : son existence n'est pas révélée."""
    student = children_of(user).filter(pk=student_id).first()
    if student is None:
        raise NotFound("Élève introuvable.")
    return student


def get_child(user: User, student_id) -> Child:
    return load_children(children_of(user).filter(pk=get_child_student(user, student_id).pk))[0]
