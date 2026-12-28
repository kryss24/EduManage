from django.urls import path

from .views import ParentConsentsView

urlpatterns = [path("parent/consents/", ParentConsentsView.as_view(), name="parent-consents")]
