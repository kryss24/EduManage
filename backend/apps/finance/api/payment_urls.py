"""Routage des paiements sous /api/payments/."""

from django.urls import path

from .payment_views import PaymentViewSet, TuitionAccountViewSet

urlpatterns = [
    path("", PaymentViewSet.as_view({"get": "list", "post": "create"}), name="payments"),
    path("summary/", TuitionAccountViewSet.as_view({"get": "summary"}), name="payment-summary"),
    path("students/", TuitionAccountViewSet.as_view({"get": "students"}), name="payment-students"),
    path(
        "students/<uuid:student_id>/status/",
        TuitionAccountViewSet.as_view({"get": "student_status"}),
        name="payment-student-status",
    ),
    path("receipts/verify/", PaymentViewSet.as_view({"get": "verify"}), name="receipt-verify"),
    path("<uuid:pk>/", PaymentViewSet.as_view({"get": "retrieve"}), name="payment-detail"),
    path("<uuid:pk>/cancel/", PaymentViewSet.as_view({"post": "cancel"}), name="payment-cancel"),
]
