"""Routage des contrôles automatiques, sous /api/checks/."""

from django.urls import path

from .views import FindingViewSet

urlpatterns = [
    path("", FindingViewSet.as_view({"get": "list"}), name="findings"),
    path("<uuid:pk>/", FindingViewSet.as_view({"get": "retrieve"}), name="finding"),
    path("<uuid:pk>/close/", FindingViewSet.as_view({"post": "close"}), name="finding-close"),
    path("<uuid:pk>/reopen/", FindingViewSet.as_view({"post": "reopen"}), name="finding-reopen"),
]
