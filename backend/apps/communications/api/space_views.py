"""Choix entre l'espace parent et l'espace enseignant d'un même compte."""

from __future__ import annotations

from copy import copy

from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.accounts.permissions import IsSharedAccount
from apps.accounts.school_access import linked_schools, open_space, spaces_of
from apps.accounts.serializers import SpaceField
from apps.communications.children import list_children, parent_schools
from apps.communications.models import Notification
from apps.core.rls import AdminReason, admin_context

from .parent_serializers import SchoolRequestSerializer
from .school_requests import school_requests


class SpaceChildSerializer(serializers.Serializer):
    student_id = serializers.UUIDField(source="student.id")
    first_name = serializers.CharField(source="student.first_name")
    classroom_name = serializers.CharField(source="classroom.name", default=None, allow_null=True)


class ParentSpaceSerializer(serializers.Serializer):
    children = SpaceChildSerializer(many=True)
    unread_count = serializers.IntegerField()


class TeacherSpaceSerializer(serializers.Serializer):
    schools = serializers.ListField(child=serializers.CharField())


class SpaceRequestSerializer(SchoolRequestSerializer):
    role = SpaceField()


class SpacesSerializer(serializers.Serializer):
    parent = ParentSpaceSerializer(allow_null=True)
    teacher = TeacherSpaceSerializer(allow_null=True)
    requests = SpaceRequestSerializer(many=True)


def _in_space(user: User, space: str) -> User | None:
    """Le compte vu depuis cet espace, sans changer celui de la requête."""
    if space not in spaces_of(user):
        return None
    seen = copy(user)
    open_space(seen, space)
    return seen


# Les deux espaces à la fois : la base n'ouvre que les écoles d'un seul.
@admin_context(AdminReason.SCHOOL_ACCESS)
def _spaces(user: User) -> dict:
    parent, teacher = (_in_space(user, space) for space in (User.Role.PARENT, User.Role.TEACHER))
    data = {"parent": None, "teacher": None, "requests": school_requests(user)}
    if parent:
        unread = Notification.objects.filter(
            user=user, school__in=parent_schools(parent), read_at__isnull=True
        )
        data["parent"] = {"children": list_children(parent), "unread_count": unread.count()}
    if teacher:
        data["teacher"] = {"schools": [school.name for school in linked_schools(teacher)]}
    return data


class SpacesView(APIView):
    """Ne tient compte ni de `X-Space` ni de `X-School-Id` : cette route sert à choisir."""

    permission_classes = [IsAuthenticated, IsSharedAccount]
    ignores_space = True

    @extend_schema(
        summary="Mes espaces et les demandes d'école",
        description="Un espace que le compte n'a pas vaut `null`.",
        responses=SpacesSerializer,
    )
    def get(self, request):
        return Response(SpacesSerializer(_spaces(request.user)).data)
