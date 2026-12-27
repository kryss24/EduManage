"""Choix du poste ou de l'espace parent, pour un compte qui a plusieurs rôles."""

from __future__ import annotations

from copy import copy

from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.academics.api.teacher_queries import own_classroom_names
from apps.accounts.models import User
from apps.accounts.permissions import IsSchoolAccount
from apps.accounts.school_access import open_space, posts_of, spaces_of
from apps.accounts.serializers import PostSerializer, SpaceField
from apps.communications.children import list_children, parent_schools
from apps.communications.models import Notification
from apps.core.rls import AdminReason, admin_context
from apps.grades.api.results import subject_statuses
from apps.tenants.models import School

from .parent_serializers import SchoolRequestSerializer
from .school_requests import school_requests


class SpaceChildSerializer(serializers.Serializer):
    student_id = serializers.UUIDField(source="student.id")
    first_name = serializers.CharField(source="student.first_name")
    classroom_name = serializers.CharField(source="classroom.name", default=None, allow_null=True)


class ParentSpaceSerializer(serializers.Serializer):
    children = SpaceChildSerializer(many=True)
    unread_count = serializers.IntegerField()


class PostSummarySerializer(PostSerializer):
    classrooms = serializers.ListField(
        child=serializers.CharField(), help_text="Classes de l'enseignant ; vide sinon."
    )
    grades_to_enter = serializers.IntegerField(
        help_text="Notes qui manquent à la séquence en cours, dans ses matières ; 0 sinon."
    )


class SpaceRequestSerializer(SchoolRequestSerializer):
    role = SpaceField()


class SpacesSerializer(serializers.Serializer):
    parent = ParentSpaceSerializer(allow_null=True)
    posts = PostSummarySerializer(many=True)
    requests = SpaceRequestSerializer(many=True)


def _as(user: User, role: str) -> User:
    """Le compte vu depuis ce rôle, sans changer celui de la requête."""
    seen = copy(user)
    open_space(seen, role)
    return seen


def _parent(user: User) -> dict | None:
    if User.Role.PARENT not in spaces_of(user):
        return None
    parent = _as(user, User.Role.PARENT)
    unread = Notification.objects.filter(
        user=user, school__in=parent_schools(parent), read_at__isnull=True
    )
    return {"children": list_children(parent), "unread_count": unread.count()}


def _grades_to_enter(teacher: User, school: School) -> int:
    """Une séquence soumise, publiée ou fermée n'attend plus rien de l'enseignant."""
    rows = subject_statuses(teacher, school)["results"]
    return sum(row["total_students"] - row["graded_count"] for row in rows if row["can_edit"])


def _posts(user: User) -> list[dict]:
    posts = posts_of(user)
    taught = [post["school"] for post in posts if post["role"] == User.Role.TEACHER]
    if taught:
        teacher = _as(user, User.Role.TEACHER)
        classrooms = own_classroom_names(teacher, taught)
    for post in posts:
        school = post["school"]
        teaches = post["role"] == User.Role.TEACHER
        post["classrooms"] = classrooms[school.pk] if teaches else []
        post["grades_to_enter"] = _grades_to_enter(teacher, school) if teaches else 0
    return posts


# Tous les rôles à la fois : la base n'ouvre que les écoles d'un seul.
@admin_context(AdminReason.SCHOOL_ACCESS)
def _spaces(user: User) -> dict:
    return {"parent": _parent(user), "posts": _posts(user), "requests": school_requests(user)}


class SpacesView(APIView):
    """Ne tient compte ni de `X-Space` ni de `X-School-Id` : cette route sert à choisir."""

    permission_classes = [IsAuthenticated, IsSchoolAccount]
    ignores_space = True

    @extend_schema(
        summary="Mes postes, mes enfants et les demandes d'école",
        description="`parent` vaut `null` pour qui n'a pas d'enfant relié.",
        responses=SpacesSerializer,
    )
    def get(self, request):
        return Response(SpacesSerializer(_spaces(request.user)).data)
