"""Routage de la plateforme, sous /api/."""

from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import LicenceViewSet, PlatformDashboardView, PublisherViewSet

router = SimpleRouter()
router.register("licences", LicenceViewSet, basename="licence")

urlpatterns = [
    path("dashboards/platform/", PlatformDashboardView.as_view(), name="dashboard-platform"),
    path(
        "publisher/",
        PublisherViewSet.as_view({"get": "retrieve", "patch": "partial_update"}),
        name="publisher",
    ),
    path("", include(router.urls)),
]
