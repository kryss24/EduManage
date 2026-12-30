"""Routage de l'emploi du temps, sous /api/timetable/."""

from django.urls import path

from .views import (
    MyTimetableViewSet,
    PeriodViewSet,
    RoomViewSet,
    ScheduleSettingsViewSet,
    TimetableChangeViewSet,
    TimetableViewSet,
)

_DETAIL = {"patch": "partial_update", "delete": "destroy"}

urlpatterns = [
    path(
        "settings/",
        ScheduleSettingsViewSet.as_view({"get": "show", "patch": "set_days"}),
        name="timetable-settings",
    ),
    path("periods/", PeriodViewSet.as_view({"post": "create"}), name="timetable-periods"),
    path("periods/<uuid:pk>/", PeriodViewSet.as_view(_DETAIL), name="timetable-period-detail"),
    path("rooms/", RoomViewSet.as_view({"post": "create"}), name="timetable-rooms"),
    path(
        "rooms/<uuid:pk>/",
        RoomViewSet.as_view({"patch": "partial_update"}),
        name="timetable-room-detail",
    ),
    path(
        "entries/",
        TimetableViewSet.as_view({"get": "list", "post": "create"}),
        name="timetable-entries",
    ),
    path("entries/<uuid:pk>/", TimetableViewSet.as_view(_DETAIL), name="timetable-entry-detail"),
    path("week/", TimetableViewSet.as_view({"get": "week"}), name="timetable-week"),
    path("changes/", TimetableChangeViewSet.as_view({"post": "create"}), name="timetable-changes"),
    path(
        "changes/<uuid:pk>/",
        TimetableChangeViewSet.as_view({"delete": "destroy"}),
        name="timetable-change-detail",
    ),
    path("mine/", MyTimetableViewSet.as_view({"get": "show"}), name="timetable-mine"),
]
