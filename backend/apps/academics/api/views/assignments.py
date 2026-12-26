"""Vues des affectations d'enseignants à une classe."""

from django.shortcuts import get_object_or_404
from drf_spectacular.helpers import forced_singular_serializer
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.academics.models import Classroom
from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.accounts.scoping import classrooms_visible_to
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin

from ..serializers import (
    AssignTeacherSerializer,
    ClassroomTeacherSerializer,
    ClassroomTeachersResponseSerializer,
)
from ..serializers.assignments import staffing_of
from ..services import assign_teacher, replace_teacher, unassign_teacher


class ClassroomTeacherViewSet(TenantScopedViewSetMixin, GenericViewSet):
    """Les deux maîtres d'une classe : un par section."""

    queryset = Classroom.objects.none()
    serializer_class = AssignTeacherSerializer
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "classrooms"
    feature_required_levels = dict.fromkeys(["create", "destroy", "replace"], AccessLevel.ADMIN)
    pagination_class = None

    def get_classroom(self):
        visible = classrooms_visible_to(self.request.user, school=self.get_scoped_school())
        return get_object_or_404(visible, pk=self.kwargs["classroom_id"])

    def _validated_teacher(self):
        serializer = self.get_serializer(data=self.request.data)
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data["teacher"]

    @extend_schema(
        summary="Maîtres d'une classe",
        responses=forced_singular_serializer(ClassroomTeachersResponseSerializer),
    )
    def list(self, request, classroom_id=None):
        classroom = self.get_classroom()
        staffing = staffing_of(classroom)
        return Response(
            {
                "classroom": classroom.id,
                "fr_teacher": staffing["FR"],
                "en_teacher": staffing["EN"],
                "is_complete": all(staffing.values()),
            }
        )

    @extend_schema(
        summary="Affecter un enseignant à une classe", responses={201: ClassroomTeacherSerializer}
    )
    def create(self, request, classroom_id=None):
        classroom = self.get_classroom()
        assignment = assign_teacher(classroom, self._validated_teacher(), request)
        return Response(ClassroomTeacherSerializer(assignment).data, status=status.HTTP_201_CREATED)

    @extend_schema(summary="Retirer un enseignant d'une classe", responses={204: None})
    def destroy(self, request, classroom_id=None, assignment_id=None):
        unassign_teacher(self.get_classroom(), assignment_id, request)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(
        summary="Remplacer un enseignant et transférer ses matières",
        responses={200: ClassroomTeacherSerializer},
    )
    def replace(self, request, classroom_id=None, assignment_id=None):
        classroom = self.get_classroom()
        assignment = replace_teacher(classroom, assignment_id, self._validated_teacher(), request)
        return Response(ClassroomTeacherSerializer(assignment).data)
