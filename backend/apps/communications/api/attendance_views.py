"""Absences d'un enfant, et motif proposé par son parent."""

from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.viewsets import ViewSet

from apps.academics.api.services import school_today
from apps.attendance.api.justification_services import propose
from apps.attendance.api.serializers import (
    ChildAttendanceSerializer,
    ChildReasonSerializer,
    ReasonWriteSerializer,
)
from apps.attendance.queries import child_attendance, justification_rows
from apps.communications.children import get_child
from apps.core.openapi import ERROR_BODY
from apps.tenants.plans import limits_for

from .access import PARENT_PERMISSIONS, validated


class ParentAttendanceViewSet(ViewSet):
    permission_classes = PARENT_PERMISSIONS

    @extend_schema(summary="Absences et retards d'un enfant", responses=ChildAttendanceSerializer)
    def show(self, request, student_id=None):
        child = get_child(request.user, student_id)
        school = child.student.school
        data = child_attendance(child, school_today(school))
        data["can_send_reason"] = limits_for(school).parent_messages
        return Response(ChildAttendanceSerializer(data).data)

    @extend_schema(
        summary="Proposer un motif d'absence à l'école",
        request={"multipart/form-data": ReasonWriteSerializer},
        responses={
            201: ChildReasonSerializer,
            409: OpenApiResponse(ERROR_BODY, "Refus, voir `code`"),
        },
    )
    def send_reason(self, request, student_id=None):
        student = get_child(request.user, student_id).student
        reason = propose(student, dict(validated(ReasonWriteSerializer, request.data)), request)
        fresh = justification_rows().get(pk=reason.pk)
        return Response(ChildReasonSerializer(fresh).data, status=status.HTTP_201_CREATED)
