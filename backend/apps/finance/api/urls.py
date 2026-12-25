"""Routage des pensions sous /api/fees/."""

from django.urls import path
from rest_framework.routers import SimpleRouter

from .views import FeeConfigViewSet

router = SimpleRouter()
router.register("configs", FeeConfigViewSet, basename="fee-config")

urlpatterns = [
    path("overview/", FeeConfigViewSet.as_view({"get": "overview"}), name="fee-overview"),
    path("copy/", FeeConfigViewSet.as_view({"post": "copy"}), name="fee-copy"),
    path(
        "classrooms/<uuid:classroom_id>/config/",
        FeeConfigViewSet.as_view({"put": "upsert"}),
        name="fee-classroom-config",
    ),
    *router.urls,
]
