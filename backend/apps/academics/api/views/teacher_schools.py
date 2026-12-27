"""Écoles de l'enseignant connecté et demandes de rattachement."""

from collections import defaultdict

from drf_spectacular.utils import extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ViewSet

from apps.academics.models import ClassroomTeacher
from apps.accounts.api.shared_accounts import accept_school, refuse_school
from apps.accounts.models import User
from apps.accounts.permissions import IsSharedAccount, IsTeacher
from apps.accounts.school_access import linked_schools, pending_accesses
from apps.core.rls import AdminReason, admin_context

from ..serializers import SchoolAnswerSerializer, TeacherSchoolsSerializer


@admin_context(AdminReason.SCHOOL_ACCESS)
def _own_schools(user) -> dict:
    schools = linked_schools(user)
    assignments = ClassroomTeacher.objects.filter(
        teacher__user=user, school__in=schools, classroom__academic_year__is_active=True
    )
    classrooms = defaultdict(list)
    names = assignments.order_by("classroom__name", "id").values_list("school", "classroom__name")
    for school_id, name in names:
        classrooms[school_id].append(name)
    requests = pending_accesses(user, User.Role.TEACHER).values("id", "school__name", "created_at")
    return {
        "results": [{"school": school, "classrooms": classrooms[school.pk]} for school in schools],
        "requests": list(requests),
    }


class TeacherSchoolViewSet(ViewSet):
    """Ne tient pas compte de `X-School-Id` : l'école ouverte vient peut-être d'être
    retirée. Ouvert même à l'enseignant sans école, pour répondre à une demande.

    La réponse se donne depuis l'un ou l'autre espace : la demande ouvre peut-être
    le premier accès de celui-ci.
    """

    def get_permissions(self):
        role = IsTeacher if self.action == "retrieve" else IsSharedAccount
        return [IsAuthenticated(), role()]

    @extend_schema(summary="Mes écoles et leurs demandes", responses=TeacherSchoolsSerializer)
    def retrieve(self, request):
        return Response(TeacherSchoolsSerializer(_own_schools(request.user)).data)

    @extend_schema(summary="Accepter une école", request=None, responses=SchoolAnswerSerializer)
    def accept(self, request, pk=None):
        accept_school(request.user, User.Role.TEACHER, pk, request)
        return Response({"ok": True})

    @extend_schema(summary="Refuser une école", request=None, responses=SchoolAnswerSerializer)
    def refuse(self, request, pk=None):
        refuse_school(request.user, User.Role.TEACHER, pk, request)
        return Response({"ok": True})
