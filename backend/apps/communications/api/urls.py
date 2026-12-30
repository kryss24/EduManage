"""Routage de l'espace parent et de la communication, sous /api/."""

from django.urls import path

from .attendance_views import ParentAttendanceViewSet
from .notice_views import SchoolNoticeViewSet
from .notification_views import NotificationViewSet
from .parent_views import ParentChildViewSet, ParentProfileViewSet
from .school_views import ParentSchoolViewSet
from .space_views import SpacesView
from .support_views import ParentSupportViewSet, SchoolSupportViewSet


def _child(action):
    return path(
        f"parent/children/<uuid:student_id>/{action}/",
        ParentChildViewSet.as_view({"get": action}),
        name=f"parent-child-{action}",
    )


def _post(prefix, viewset, action, name):
    return path(
        f"{prefix}/<uuid:pk>/{action}/", viewset.as_view({"post": action}), name=f"{name}-{action}"
    )


urlpatterns = [
    path("spaces/", SpacesView.as_view(), name="spaces"),
    path("parent/children/", ParentChildViewSet.as_view({"get": "list"}), name="parent-children"),
    _child("overview"),
    _child("results"),
    _child("tuition"),
    _child("timetable"),
    path(
        "parent/children/<uuid:student_id>/attendance/",
        ParentAttendanceViewSet.as_view({"get": "show"}),
        name="parent-child-attendance",
    ),
    path(
        "parent/children/<uuid:student_id>/absence-reasons/",
        ParentAttendanceViewSet.as_view({"post": "send_reason"}),
        name="parent-child-absence-reasons",
    ),
    path(
        "parent/profile/",
        ParentProfileViewSet.as_view({"get": "retrieve", "patch": "partial_update"}),
        name="parent-profile",
    ),
    path(
        "parent/schools/", ParentSchoolViewSet.as_view({"get": "retrieve"}), name="parent-schools"
    ),
    _post("parent/school-requests", ParentSchoolViewSet, "accept", "parent-school-request"),
    _post("parent/school-requests", ParentSchoolViewSet, "refuse", "parent-school-request"),
    path(
        "parent/notifications/",
        NotificationViewSet.as_view({"get": "list"}),
        name="parent-notifications",
    ),
    path(
        "parent/notifications/unread-count/",
        NotificationViewSet.as_view({"get": "unread_count"}),
        name="parent-notifications-unread-count",
    ),
    path(
        "parent/notifications/read-all/",
        NotificationViewSet.as_view({"post": "read_all"}),
        name="parent-notifications-read-all",
    ),
    _post("parent/notifications", NotificationViewSet, "read", "parent-notification"),
    path(
        "parent/support-requests/",
        ParentSupportViewSet.as_view({"get": "list", "post": "create"}),
        name="parent-support",
    ),
    path(
        "parent/support-requests/<uuid:pk>/",
        ParentSupportViewSet.as_view({"get": "retrieve"}),
        name="parent-support-detail",
    ),
    _post("parent/support-requests", ParentSupportViewSet, "messages", "parent-support"),
    _post("parent/support-requests", ParentSupportViewSet, "resolve", "parent-support"),
    path(
        "support-requests/", SchoolSupportViewSet.as_view({"get": "list"}), name="support-requests"
    ),
    path(
        "support-requests/<uuid:pk>/",
        SchoolSupportViewSet.as_view({"get": "retrieve"}),
        name="support-request-detail",
    ),
    _post("support-requests", SchoolSupportViewSet, "messages", "support-request"),
    _post("support-requests", SchoolSupportViewSet, "resolve", "support-request"),
    path(
        "school-notices/",
        SchoolNoticeViewSet.as_view({"get": "list", "post": "create"}),
        name="school-notices",
    ),
    path(
        "school-notices/<uuid:pk>/",
        SchoolNoticeViewSet.as_view({"patch": "partial_update", "delete": "destroy"}),
        name="school-notice-detail",
    ),
    _post("school-notices", SchoolNoticeViewSet, "publish", "school-notice"),
    _post("school-notices", SchoolNoticeViewSet, "reject", "school-notice"),
]
