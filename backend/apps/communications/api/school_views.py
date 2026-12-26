"""Écoles du parent connecté et demandes de rattachement."""

from collections import defaultdict

from drf_spectacular.utils import extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ViewSet

from apps.academics.models import StudentGuardian
from apps.accounts.api.shared_accounts import accept_school, refuse_school
from apps.accounts.school_access import pending_accesses
from apps.communications.children import parent_schools
from apps.core.rls import AdminReason, admin_context

from .access import IsParentAccount
from .parent_serializers import DoneSerializer, ParentSchoolsSerializer


@admin_context(AdminReason.SCHOOL_ACCESS)
def _requests(user) -> list[dict]:
    accesses = list(pending_accesses(user).select_related("school"))
    links = StudentGuardian.objects.filter(
        guardian__user=user, school__in=[access.school_id for access in accesses]
    ).select_related("student")
    names = defaultdict(list)
    for link in links.order_by("student__first_name", "id"):
        names[link.school_id].append(f"{link.student.first_name} {link.student.last_name[:1]}.")
    return [
        {
            "id": access.pk,
            "school_name": access.school.name,
            "student_names": names[access.school_id],
            "created_at": access.created_at,
        }
        for access in accesses
    ]


class ParentSchoolViewSet(ViewSet):
    """Ouvert même au parent qui n'a plus d'école : il peut répondre à une demande."""

    permission_classes = [IsAuthenticated, IsParentAccount]

    @extend_schema(summary="Mes écoles et leurs demandes", responses=ParentSchoolsSerializer)
    def retrieve(self, request):
        data = {"results": parent_schools(request.user), "requests": _requests(request.user)}
        return Response(ParentSchoolsSerializer(data).data)

    @extend_schema(summary="Accepter une école", request=None, responses=DoneSerializer)
    def accept(self, request, pk=None):
        accept_school(request.user, pk, request)
        return Response({"ok": True})

    @extend_schema(summary="Refuser une école", request=None, responses=DoneSerializer)
    def refuse(self, request, pk=None):
        refuse_school(request.user, pk, request)
        return Response({"ok": True})
