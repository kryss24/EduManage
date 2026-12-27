"""Écoles du parent connecté et demandes de rattachement."""

from drf_spectacular.utils import extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import ViewSet

from apps.accounts.api.shared_accounts import accept_school, refuse_school
from apps.accounts.models import User
from apps.accounts.permissions import IsSchoolAccount
from apps.communications.children import parent_schools

from .access import IsParentAccount
from .parent_serializers import DoneSerializer, ParentSchoolsSerializer
from .school_requests import school_requests


class ParentSchoolViewSet(ViewSet):
    """Ouvert même au parent qui n'a plus d'école : il peut répondre à une demande.

    La réponse se donne quel que soit le rôle ouvert : la demande ouvre peut-être le
    premier accès de celui-ci.
    """

    def get_permissions(self):
        role = IsParentAccount if self.action == "retrieve" else IsSchoolAccount
        return [IsAuthenticated(), role()]

    @extend_schema(summary="Mes écoles et leurs demandes", responses=ParentSchoolsSerializer)
    def retrieve(self, request):
        data = {
            "results": parent_schools(request.user),
            "requests": school_requests(request.user, User.Role.PARENT),
        }
        return Response(ParentSchoolsSerializer(data).data)

    @extend_schema(summary="Accepter une école", request=None, responses=DoneSerializer)
    def accept(self, request, pk=None):
        accept_school(request.user, (User.Role.PARENT,), pk, request)
        return Response({"ok": True})

    @extend_schema(summary="Refuser une école", request=None, responses=DoneSerializer)
    def refuse(self, request, pk=None):
        refuse_school(request.user, (User.Role.PARENT,), pk, request)
        return Response({"ok": True})
