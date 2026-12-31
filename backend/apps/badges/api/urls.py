"""Routage des cartes d'élève et du travail sans réseau, sous /api/badges/."""

from django.urls import path

from .views import OfflineViewSet, PupilCardViewSet

urlpatterns = [
    path("students/<uuid:pk>/", PupilCardViewSet.as_view({"get": "retrieve"}), name="pupil-card"),
    path(
        "students/<uuid:pk>/replace/",
        PupilCardViewSet.as_view({"post": "replace"}),
        name="pupil-card-replace",
    ),
    path("offline/", OfflineViewSet.as_view({"get": "retrieve"}), name="attendance-offline"),
]
