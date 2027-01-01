"""Vues de l'espace parent : enfants, résultats, pension et profil."""

from drf_spectacular.helpers import forced_singular_serializer
from drf_spectacular.utils import extend_schema
from rest_framework.response import Response
from rest_framework.viewsets import ViewSet

from apps.academics.api.services import school_today
from apps.communications.children import children_of, get_child, list_children
from apps.core.audit import record_audit
from apps.core.rls import AdminReason, admin_context
from apps.grades.honor_roll import honor_rolls_of
from apps.scheduling.api.serializers import WeekQuerySerializer, WeekSerializer
from apps.scheduling.weeks import lessons_of_week, week_view

from .access import PARENT_PERMISSIONS, validated
from .parent_queries import (
    child_annual,
    child_overview,
    child_results,
    child_tuition,
    child_years,
)
from .parent_serializers import (
    ChildOverviewSerializer,
    ChildrenSerializer,
    ChildResultsSerializer,
    ChildSerializer,
    ChildTuitionSerializer,
    ParentProfileSerializer,
    SequenceQuerySerializer,
    YearQuerySerializer,
)


class ParentChildViewSet(ViewSet):
    """Lecture seule, toutes écoles réunies. Un enfant d'une autre famille répond 404."""

    permission_classes = PARENT_PERMISSIONS

    def _child(self, student_id):
        return get_child(self.request.user, student_id)

    def _child_of_year(self, student_id):
        query = validated(YearQuerySerializer, self.request.query_params)
        return get_child(self.request.user, student_id, query.get("academic_year"))

    def _sequence_id(self):
        return validated(SequenceQuerySerializer, self.request.query_params).get("sequence")

    @extend_schema(summary="Mes enfants", responses=forced_singular_serializer(ChildrenSerializer))
    def list(self, request):
        return Response({"results": ChildSerializer(list_children(request.user), many=True).data})

    @extend_schema(
        summary="Accueil d'un enfant",
        parameters=[SequenceQuerySerializer],
        responses=ChildOverviewSerializer,
    )
    def overview(self, request, student_id=None):
        child = self._child(student_id)
        data = child_overview(child.student.school, child, self._sequence_id())
        return Response(ChildOverviewSerializer(data).data)

    @extend_schema(
        summary="Résultats publiés d'un enfant",
        parameters=[SequenceQuerySerializer],
        responses=ChildResultsSerializer,
    )
    def results(self, request, student_id=None):
        child = self._child_of_year(student_id)
        data = child_results(child.student.school, child, self._sequence_id())
        data["honor_rolls"] = honor_rolls_of(child.student)
        data["years"] = child_years(child)
        data["annual"] = child_annual(child, [item["average"] for item in data["evolution"]])
        return Response(ChildResultsSerializer(data).data)

    @extend_schema(
        summary="Pension, paiements et reçus d'un enfant",
        parameters=[YearQuerySerializer],
        responses=ChildTuitionSerializer,
    )
    def tuition(self, request, student_id=None):
        child = self._child_of_year(student_id)
        data = child_tuition(child.student.school, child)
        return Response(ChildTuitionSerializer(data).data)

    @extend_schema(
        summary="Emploi du temps d'un enfant",
        parameters=[WeekQuerySerializer],
        responses=WeekSerializer,
    )
    def timetable(self, request, student_id=None):
        child = self._child(student_id)
        school = child.student.school
        query = validated(WeekQuerySerializer, request.query_params)
        day = query.get("date") or school_today(school)
        year = child.year if child.year and child.year.is_active else None
        lessons = lessons_of_week(year, day, classroom=child.classroom)
        return Response(WeekSerializer(week_view(school, day, lessons)).data)


class ParentProfileViewSet(ViewSet):
    """Compte du parent connecté. La fiche tuteur de l'école n'est pas modifiée."""

    permission_classes = PARENT_PERMISSIONS

    def _serializer(self, **kwargs):
        user = self.request.user
        context = {"children_count": children_of(user).count()}
        return ParentProfileSerializer(user, context=context, **kwargs)

    @extend_schema(summary="Mon profil", responses=ParentProfileSerializer)
    def retrieve(self, request):
        return Response(self._serializer().data)

    @extend_schema(
        summary="Modifier mon prénom, mon nom ou mon téléphone",
        request=ParentProfileSerializer,
        responses=ParentProfileSerializer,
    )
    def partial_update(self, request):
        serializer = self._serializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        with admin_context(AdminReason.OWN_PROFILE):
            serializer.save()
        record_audit(
            request,
            action="update_own_profile",
            entity_type="User",
            entity_id=request.user.id,
            metadata={"fields": sorted(serializer.validated_data)},
        )
        return Response(serializer.data)
