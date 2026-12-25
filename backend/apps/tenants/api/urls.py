from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .identity_views import SchoolImageViewSet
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
    path(
        "school-settings/images/",
        SchoolImageViewSet.as_view({"get": "list"}),
        name="school-images",
    ),
    path(
        "school-settings/images/<str:kind>/",
        SchoolImageViewSet.as_view({"get": "retrieve", "post": "create", "delete": "destroy"}),
        name="school-image",
    ),
    path("", include(router.urls)),
]
