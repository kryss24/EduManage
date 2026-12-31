"""Routage du pointage, sous /api/check-ins/."""

from django.urls import path

from .views import CheckInViewSet, RoomCodeViewSet

urlpatterns = [
    path("", CheckInViewSet.as_view({"post": "create"}), name="check-ins"),
    path("mine/", CheckInViewSet.as_view({"get": "mine"}), name="check-ins-mine"),
    path(
        "arrivals/",
        CheckInViewSet.as_view({"get": "arrivals", "post": "note"}),
        name="check-in-arrivals",
    ),
    path(
        "teachers/<uuid:pk>/",
        CheckInViewSet.as_view({"get": "month"}),
        name="check-in-teacher",
    ),
    path(
        "teachers/<uuid:pk>/unlink-phone/",
        CheckInViewSet.as_view({"post": "unlink"}),
        name="check-in-unlink-phone",
    ),
    path("room-codes/", RoomCodeViewSet.as_view({"get": "list"}), name="room-codes"),
    path(
        "room-codes/<uuid:pk>/renew/",
        RoomCodeViewSet.as_view({"post": "renew"}),
        name="room-code-renew",
    ),
]
