"""Routage des salaires, sous /api/."""

from django.urls import path

from .salary_views import OwnSalaryViewSet, SalaryViewSet

urlpatterns = [
    path("salaries/teachers/", SalaryViewSet.as_view({"get": "teachers"}), name="salary-teachers"),
    path(
        "salaries/payments/",
        SalaryViewSet.as_view({"get": "history", "post": "pay"}),
        name="salary-payments",
    ),
    path(
        "salaries/payments/<uuid:pk>/cancel/",
        SalaryViewSet.as_view({"post": "cancel"}),
        name="salary-cancel",
    ),
    path("teachers/me/salaries/", OwnSalaryViewSet.as_view({"get": "list"}), name="own-salaries"),
]
