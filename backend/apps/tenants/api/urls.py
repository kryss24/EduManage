from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import OwnSchoolView, SchoolSettingsViewSet, SchoolViewSet

app_name = "tenants"

router = SimpleRouter()
router.register("schools", SchoolViewSet, basename="school")

urlpatterns = [
    path("school/", OwnSchoolView.as_view(), name="own-school"),
    path(
        "school-settings/",
        SchoolSettingsViewSet.as_view({"get": "retrieve", "patch": "partial_update"}),
        name="school-settings",
    ),
    path("", include(router.urls)),
]
