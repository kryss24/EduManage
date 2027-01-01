"""Heures des vacataires, relevé des permanents et détail d'un salaire à payer."""

from django.http import Http404
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.academics.api.services.context import school_today, school_zone
from apps.academics.models import Teacher
from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess, IsTeacher
from apps.core.openapi import ERROR_BODY
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin
from apps.payroll.hours import hourly_teachers, month_hours, record_month
from apps.payroll.lessons import Evidence, Payroll, payroll_of
from apps.payroll.models import TeachingHour
from apps.payroll.payslip import payslip
from apps.payroll.statements import statements

from . import services
from .serializers import (
    DeductionWriteSerializer,
    HourDecisionSerializer,
    MonthHoursSerializer,
    MonthQuerySerializer,
    MonthStatementsSerializer,
    OwnMonthSerializer,
    PayslipQuerySerializer,
    PayslipSerializer,
    ReasonSerializer,
    StatementSerializer,
    TeacherHoursMonthSerializer,
)
from .summaries import summaries

CONFLICT = OpenApiResponse(ERROR_BODY, "Refus, voir `code`")


def _validated(serializer_class, data):
    serializer = serializer_class(data=data)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data


class PayrollViewSet(TenantScopedViewSetMixin, GenericViewSet):
    """La caisse lit ; la direction décide."""

    queryset = TeachingHour.objects.none()
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "teacher_salaries"
    feature_required_levels = {
        "hours": AccessLevel.READ,
        "teacher_hours": AccessLevel.READ,
        "permanents": AccessLevel.READ,
        "payslip": AccessLevel.READ,
        "decide": AccessLevel.ADMIN,
        "correct": AccessLevel.ADMIN,
        "cancel_correction": AccessLevel.ADMIN,
        "deduct": AccessLevel.ADMIN,
    }
    pagination_class = None
    filter_backends = []

    def _month(self, query: dict):
        return query.get("month") or school_today(self.get_scoped_school()).replace(day=1)

    def _payroll(self) -> Payroll:
        query = _validated(MonthQuerySerializer, self.request.query_params)
        return services.open_payroll(self.get_scoped_school(), self._month(query))

    def _own_hour(self, pk) -> None:
        if not TeachingHour.objects.filter(school=self.get_scoped_school(), pk=pk).exists():
            raise Http404

    @extend_schema(
        summary="Heures du mois, vacataire par vacataire",
        parameters=[MonthQuerySerializer],
        responses={200: MonthHoursSerializer, 409: CONFLICT},
    )
    def hours(self, request):
        payroll = self._payroll()
        record_month(payroll)
        rows = summaries(payroll, list(hourly_teachers(payroll)))
        return Response(MonthHoursSerializer({"month": payroll.month, "teachers": rows}).data)

    @extend_schema(
        summary="Heures du mois d'un vacataire, cours par cours",
        parameters=[MonthQuerySerializer],
        responses={200: TeacherHoursMonthSerializer, 409: CONFLICT},
    )
    def teacher_hours(self, request, pk=None):
        teacher = services.find_teacher(self.get_scoped_school(), pk)
        payroll = self._payroll()
        record_month(payroll, teacher)
        rows = month_hours(payroll).filter(teacher=teacher)
        data = {
            "month": payroll.month,
            "summary": summaries(payroll, [teacher])[0],
            "hours": rows.select_related("decided_by", "correction").order_by(
                "-date", "-start_time"
            ),
        }
        zone = school_zone(payroll.school)
        context = {
            "evidence": Evidence(payroll, payroll.month, payroll.last_day),
            "clock": lambda moment: f"{moment.astimezone(zone):%H:%M}",
        }
        return Response(TeacherHoursMonthSerializer(data, context=context).data)

    @extend_schema(
        summary="Valider ou rejeter des cours, ou revenir sur la décision",
        request=HourDecisionSerializer,
        responses={204: None, 409: CONFLICT},
    )
    def decide(self, request):
        data = _validated(HourDecisionSerializer, request.data)
        services.decide_hours(self.get_scoped_school(), data, request)
        return Response(status=204)

    @extend_schema(
        summary="Corriger un cours déjà payé, avec le prochain salaire",
        request=ReasonSerializer,
        responses={204: None, 409: CONFLICT},
    )
    def correct(self, request, pk=None):
        self._own_hour(pk)
        reason = _validated(ReasonSerializer, request.data)["reason"]
        services.correct_hour(self.get_scoped_school(), pk, reason, request)
        return Response(status=204)

    @extend_schema(
        summary="Retirer une correction pas encore payée", responses={204: None, 409: CONFLICT}
    )
    def cancel_correction(self, request, pk=None):
        self._own_hour(pk)
        services.cancel_correction(self.get_scoped_school(), pk, request)
        return Response(status=204)

    @extend_schema(
        summary="Cours non faits et retards des permanents",
        parameters=[MonthQuerySerializer],
        responses={200: MonthStatementsSerializer, 409: CONFLICT},
    )
    def permanents(self, request):
        payroll = self._payroll()
        data = {
            "month": payroll.month,
            "suggests_deductions": payroll.settings.suggest_deductions,
            "teachers": statements(payroll),
        }
        return Response(MonthStatementsSerializer(data).data)

    @extend_schema(
        summary="Appliquer une retenue, ou ne rien retenir",
        request=DeductionWriteSerializer,
        responses={200: StatementSerializer, 409: CONFLICT},
    )
    def deduct(self, request, pk=None):
        school = self.get_scoped_school()
        services.find_teacher(school, pk)
        data = _validated(DeductionWriteSerializer, request.data)
        teacher = services.decide_deduction(school, pk, data, request)
        return Response(
            StatementSerializer(statements(payroll_of(school, data["month"]), teacher)[0]).data
        )

    @extend_schema(
        summary="Détail du salaire à payer",
        parameters=[PayslipQuerySerializer],
        responses=PayslipSerializer,
    )
    def payslip(self, request):
        """Toutes les offres : sans suivi des heures, seul le salaire mensuel est rendu."""
        query = _validated(PayslipQuerySerializer, request.query_params)
        school = self.get_scoped_school()
        teacher = services.find_teacher(school, query["teacher"])
        payroll = payroll_of(school, self._month(query))
        record_month(payroll, teacher)
        return Response(PayslipSerializer(payslip(payroll, teacher)).data)


class OwnHoursViewSet(TenantScopedViewSetMixin, GenericViewSet):
    """Les heures de l'enseignant connecté, et de lui seul."""

    queryset = TeachingHour.objects.none()
    permission_classes = [IsAuthenticated, SchoolIsActive, IsTeacher]
    pagination_class = None
    filter_backends = []

    @extend_schema(
        summary="Mes heures du mois (enseignant connecté)",
        parameters=[MonthQuerySerializer],
        responses=OwnMonthSerializer,
    )
    def month(self, request):
        query = _validated(MonthQuerySerializer, request.query_params)
        school = self.get_scoped_school()
        month = query.get("month") or school_today(school).replace(day=1)
        payroll = payroll_of(school, month)
        teacher = Teacher.objects.filter(school=school, user=request.user).first()
        data = {"month": month, "summary": None, "hours": []}
        if teacher and payroll.pays_hours_of(teacher):
            record_month(payroll, teacher)
            rows = month_hours(payroll).filter(teacher=teacher).select_related("correction")
            data["summary"] = summaries(payroll, [teacher])[0]
            data["hours"] = rows.order_by("-date", "-start_time")
        return Response(OwnMonthSerializer(data).data)
