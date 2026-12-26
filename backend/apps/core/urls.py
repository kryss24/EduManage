from django.urls import path

from .views import HealthCheckView, ReadinessView

app_name = "core"

urlpatterns = [
    path("health/", HealthCheckView.as_view(), name="health"),
    path("ready/", ReadinessView.as_view(), name="ready"),
]
