"""Routage des tableaux de bord, sous /api/dashboards/."""

from django.urls import path

from .views import AdminDashboardViewSet, TeacherDashboardViewSet

urlpatterns = [
    path("admin/", AdminDashboardViewSet.as_view({"get": "dashboard"}), name="dashboard-admin"),
    path(
        "activities/",
        AdminDashboardViewSet.as_view({"get": "activities"}),
        name="dashboard-activities",
    ),
    path(
        "teacher/", TeacherDashboardViewSet.as_view({"get": "dashboard"}), name="dashboard-teacher"
    ),
]
