from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views import OwnSchoolView, SchoolViewSet

app_name = "tenants"

router = SimpleRouter()
router.register("schools", SchoolViewSet, basename="school")

urlpatterns = [
    path("school/", OwnSchoolView.as_view(), name="own-school"),
    path("", include(router.urls)),
]
