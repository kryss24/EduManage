from rest_framework.routers import SimpleRouter

from .views import SchoolUserViewSet

app_name = "users"

router = SimpleRouter()
router.register("users", SchoolUserViewSet, basename="user")

urlpatterns = router.urls
