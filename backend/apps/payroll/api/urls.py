"""Routage des heures et de la paie, sous /api/."""

from django.urls import path

from .views import OwnHoursViewSet, PayrollViewSet


def _view(**actions):
    return PayrollViewSet.as_view(actions)


urlpatterns = [
    path("payroll/hours/", _view(get="hours"), name="payroll-hours"),
    path("payroll/hours/decide/", _view(post="decide"), name="payroll-decide"),
    path(
        "payroll/corrections/<uuid:pk>/",
        _view(post="correct", delete="cancel_correction"),
        name="payroll-correction",
    ),
    path("payroll/teachers/<uuid:pk>/hours/", _view(get="teacher_hours"), name="payroll-teacher"),
    path("payroll/teachers/<uuid:pk>/deduction/", _view(put="deduct"), name="payroll-deduction"),
    path("payroll/permanents/", _view(get="permanents"), name="payroll-permanents"),
    path("payroll/payslip/", _view(get="payslip"), name="payroll-payslip"),
    path("teachers/me/hours/", OwnHoursViewSet.as_view({"get": "month"}), name="own-hours"),
]
