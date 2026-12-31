"""Routage des alertes sur les téléphones, sous /api/parent/alerts/."""

from django.urls import path

from .views import AlertViewSet

urlpatterns = [
    path("", AlertViewSet.as_view({"get": "show"}), name="parent-alerts"),
    path("devices/", AlertViewSet.as_view({"post": "create"}), name="alert-devices"),
    path(
        "devices/<uuid:pk>/",
        AlertViewSet.as_view({"patch": "partial_update", "delete": "destroy"}),
        name="alert-device",
    ),
    path("devices/<uuid:pk>/test/", AlertViewSet.as_view({"post": "test"}), name="alert-test"),
]
