from django.urls import path
from rest_framework.routers import SimpleRouter

from .post_requests import PostRequestViewSet
from .views import SchoolUserViewSet

app_name = "users"

router = SimpleRouter()
router.register("users", SchoolUserViewSet, basename="user")

urlpatterns = [
    *router.urls,
    *[
        path(
            f"post-requests/<uuid:pk>/{action}/",
            PostRequestViewSet.as_view({"post": action}),
            name=f"post-request-{action}",
        )
        for action in ("accept", "refuse")
    ],
]
