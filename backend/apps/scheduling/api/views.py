"""Emploi du temps : la direction le construit, l'enseignant lit le sien."""

from drf_spectacular.helpers import forced_singular_serializer
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.academics.api.services import school_today
from apps.academics.models import Teacher
from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess, IsTeacher
from apps.core.openapi import ERROR_BODY
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin
from apps.scheduling.models import Period, Room, TimetableChange, TimetableEntry
from apps.scheduling.weeks import active_year, lessons_of_week, school_days, week_view

from .serializers import (
    ChangeWriteSerializer,
    DirectionWeekSerializer,
    EntryListSerializer,
    EntrySerializer,
    EntryUpdateSerializer,
    EntryWriteSerializer,
    PeriodSerializer,
    RoomSerializer,
    ScheduleSettingsSerializer,
    SchoolDaysSerializer,
    ScopedWeekQuerySerializer,
    ScopeSerializer,
    TeacherWeekSerializer,
    WeekQuerySerializer,
)
from .services import add_entry, change_lesson, delete_entry, undo_change, update_entry
from .settings_services import (
    delete_period,
    save_period,
    save_room,
    set_school_days,
    usual_classrooms,
)

CONFLICT = OpenApiResponse(ERROR_BODY, "Refus, voir `code`")


class DirectionViewSet(TenantScopedViewSetMixin, GenericViewSet):
    """Tout est réservé à la direction, lecture comprise."""

    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "classrooms"
    pagination_class = None
    filter_backends = []

    @property
    def feature_required_levels(self):
        return {self.action: AccessLevel.ADMIN}

    def _validated(self, serializer_class, data=None, instance=None):
        serializer = serializer_class(
            instance,
            data=self.request.data if data is None else data,
            partial=instance is not None,
            context=self.get_serializer_context(),
        )
        serializer.is_valid(raise_exception=True)
        return dict(serializer.validated_data)


class ScheduleSettingsViewSet(DirectionViewSet):
    serializer_class = ScheduleSettingsSerializer

    @extend_schema(
        summary="Jours de cours, plages horaires et salles", responses=ScheduleSettingsSerializer
    )
    def show(self, request):
        school = self.get_scoped_school()
        data = {
            "school_days": school_days(school),
            "periods": Period.objects.filter(school=school),
            "rooms": Room.objects.filter(school=school),
        }
        context = {"usual_classrooms": usual_classrooms(school)}
        return Response(ScheduleSettingsSerializer(data, context=context).data)

    @extend_schema(
        summary="Choisir les jours de cours",
        request=SchoolDaysSerializer,
        responses={200: ScheduleSettingsSerializer, 409: CONFLICT},
    )
    def set_days(self, request):
        days = self._validated(SchoolDaysSerializer)["school_days"]
        set_school_days(self.get_scoped_school(), days, request)
        return self.show(request)


class PeriodViewSet(DirectionViewSet):
    queryset = Period.objects.select_related("school")
    serializer_class = PeriodSerializer

    @extend_schema(
        summary="Ajouter une plage horaire", responses={201: PeriodSerializer, 409: CONFLICT}
    )
    def create(self, request):
        period = Period(school=self.get_scoped_school())
        period = save_period(period, self._validated(PeriodSerializer), request)
        return Response(PeriodSerializer(period).data, status=status.HTTP_201_CREATED)

    @extend_schema(
        summary="Modifier une plage horaire", responses={200: PeriodSerializer, 409: CONFLICT}
    )
    def partial_update(self, request, pk=None):
        period = self.get_object()
        data = self._validated(PeriodSerializer, instance=period)
        return Response(PeriodSerializer(save_period(period, data, request)).data)

    @extend_schema(summary="Supprimer une plage sans cours", responses={204: None, 409: CONFLICT})
    def destroy(self, request, pk=None):
        delete_period(self.get_object(), request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class RoomViewSet(DirectionViewSet):
    queryset = Room.objects.select_related("school")
    serializer_class = RoomSerializer

    @extend_schema(summary="Ajouter une salle", responses={201: RoomSerializer})
    def create(self, request):
        room = Room(school=self.get_scoped_school())
        room = save_room(room, self._validated(RoomSerializer), request)
        return Response(RoomSerializer(room).data, status=status.HTTP_201_CREATED)

    @extend_schema(
        summary="Modifier ou désactiver une salle", responses={200: RoomSerializer, 409: CONFLICT}
    )
    def partial_update(self, request, pk=None):
        room = self.get_object()
        data = self._validated(RoomSerializer, instance=room)
        return Response(RoomSerializer(save_room(room, data, request)).data)


class TimetableViewSet(DirectionViewSet):
    queryset = TimetableEntry.objects.select_related(
        "classroom", "subject", "teacher", "room", "school"
    )
    serializer_class = EntrySerializer

    @extend_schema(
        summary="Semaine habituelle d'une classe, d'un enseignant ou d'une salle",
        parameters=[ScopeSerializer],
        responses=forced_singular_serializer(EntryListSerializer),
    )
    def list(self, request):
        scope = self._validated(ScopeSerializer, request.query_params)
        entries = self.get_queryset().filter(**scope)
        if "classroom" not in scope:
            entries = entries.filter(academic_year__is_active=True)
        return Response({"results": EntrySerializer(entries, many=True).data})

    @extend_schema(
        summary="Placer un cours",
        request=EntryWriteSerializer,
        responses={201: EntrySerializer, 409: CONFLICT},
    )
    def create(self, request):
        data = self._validated(EntryWriteSerializer)
        entry = add_entry(self.get_scoped_school(), data, request)
        return Response(EntrySerializer(entry).data, status=status.HTTP_201_CREATED)

    @extend_schema(
        summary="Changer la matière ou la salle d'un cours",
        request=EntryUpdateSerializer(partial=True),
        responses={200: EntrySerializer, 409: CONFLICT},
    )
    def partial_update(self, request, pk=None):
        entry = self.get_object()
        data = self._validated(EntryUpdateSerializer, instance=entry)
        return Response(EntrySerializer(update_entry(entry, data, request)).data)

    @extend_schema(
        summary="Retirer un cours et ses changements", responses={204: None, 409: CONFLICT}
    )
    def destroy(self, request, pk=None):
        delete_entry(self.get_object(), request)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(
        summary="Une semaine précise, changements compris",
        parameters=[ScopedWeekQuerySerializer],
        responses=DirectionWeekSerializer,
    )
    def week(self, request):
        scope = self._validated(ScopedWeekQuerySerializer, request.query_params)
        school = self.get_scoped_school()
        day = scope.pop("date", None) or school_today(school)
        classroom = scope.get("classroom")
        year = classroom.academic_year if classroom else active_year(school)
        data = week_view(school, day, lessons_of_week(year, day, **scope))
        return Response(DirectionWeekSerializer(data).data)


class TimetableChangeViewSet(DirectionViewSet):
    queryset = TimetableChange.objects.select_related("school", "entry")
    serializer_class = ChangeWriteSerializer

    @extend_schema(
        summary="Annuler, déplacer ou faire remplacer un cours à une date",
        request=ChangeWriteSerializer,
        responses={201: None, 409: CONFLICT},
    )
    def create(self, request):
        change_lesson(self._validated(ChangeWriteSerializer), request)
        return Response(status=status.HTTP_201_CREATED)

    @extend_schema(summary="Revenir au cours prévu", responses={204: None, 409: CONFLICT})
    def destroy(self, request, pk=None):
        undo_change(self.get_object(), request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MyTimetableViewSet(TenantScopedViewSetMixin, GenericViewSet):
    """Cours de l'enseignant connecté dans l'école ouverte, remplacements compris."""

    permission_classes = [IsAuthenticated, SchoolIsActive, IsTeacher]
    serializer_class = TeacherWeekSerializer
    pagination_class = None
    filter_backends = []

    @extend_schema(
        summary="Mes cours de la semaine",
        parameters=[WeekQuerySerializer],
        responses=TeacherWeekSerializer,
    )
    def show(self, request):
        query = WeekQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        school = self.get_scoped_school()
        day = query.validated_data.get("date") or school_today(school)
        teacher = Teacher.objects.filter(school=school, user=request.user).first()
        lessons = lessons_of_week(active_year(school), day, teacher=teacher) if teacher else []
        data = week_view(school, day, lessons)
        return Response(TeacherWeekSerializer(data, context={"teacher": teacher}).data)
