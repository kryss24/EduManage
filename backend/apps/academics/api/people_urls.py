"""Routage des élèves et des tuteurs, directement sous /api/."""

from rest_framework.routers import SimpleRouter

from .views import GuardianViewSet, StudentViewSet

router = SimpleRouter()
router.register("students", StudentViewSet, basename="student")
router.register("guardians", GuardianViewSet, basename="guardian")

urlpatterns = router.urls
