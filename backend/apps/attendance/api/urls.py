"""Routage des présences, sous /api/attendance/."""

from django.urls import path

from .views import PROOF_RENDERERS, AbsenceViewSet, JustificationViewSet, RollCallViewSet

urlpatterns = [
    path(
        "roll-calls/",
        RollCallViewSet.as_view({"get": "list", "post": "create"}),
        name="roll-calls",
    ),
    path("roll-calls/sheet/", RollCallViewSet.as_view({"get": "sheet"}), name="roll-call-sheet"),
    path(
        "roll-calls/<uuid:pk>/correct/",
        RollCallViewSet.as_view({"post": "correct"}),
        name="roll-call-correct",
    ),
    path("absences/", AbsenceViewSet.as_view({"get": "list"}), name="absences"),
    path(
        "justifications/",
        JustificationViewSet.as_view({"get": "list", "post": "create"}),
        name="justifications",
    ),
    path(
        "justifications/<uuid:pk>/decide/",
        JustificationViewSet.as_view({"post": "decide"}),
        name="justification-decide",
    ),
    path(
        "justifications/<uuid:pk>/proof/",
        JustificationViewSet.as_view({"get": "proof"}, renderer_classes=PROOF_RENDERERS),
        name="justification-proof",
    ),
]
