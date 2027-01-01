"""Vues des salaires."""

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import mixins
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.academics.api.services.context import school_today
from apps.academics.models import Teacher
from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess, IsTeacher
from apps.core.idempotency import HEADER, get_idempotency_key, run_idempotent
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin
from apps.finance.models import SalaryPayment
from apps.finance.months import format_month

from .payment_serializers import CancelSerializer
from .salary_queries import filter_teachers, month_totals, salary_payments, teachers_for_month
from .salary_serializers import (
    OwnSalarySerializer,
    SalaryHistoryQuerySerializer,
    SalaryPaymentSerializer,
    SalaryWriteSerializer,
    TeacherSalarySerializer,
    TeachersQuerySerializer,
)
from .salary_services import cancel_salary, record_salary


def _validated(serializer_class, data):
    serializer = serializer_class(data=data)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data


class SalaryViewSet(TenantScopedViewSetMixin, GenericViewSet):
    """Le caissier paie, la direction peut aussi annuler. Aucune suppression."""

    queryset = SalaryPayment.objects.none()
    serializer_class = SalaryPaymentSerializer
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "teacher_salaries"
    feature_required_levels = {"cancel": AccessLevel.ADMIN}
    pagination_class = StandardPagination

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return SalaryPayment.objects.none()
        return salary_payments(self.get_scoped_school()).prefetch_related("lines")

    def _shown(self, payment):
        return SalaryPaymentSerializer(self.get_queryset().get(pk=payment.pk)).data

    @extend_schema(
        summary="Enseignants, salaire et état du mois",
        parameters=[TeachersQuerySerializer],
        responses=TeacherSalarySerializer(many=True),
    )
    def teachers(self, request):
        query = _validated(TeachersQuerySerializer, request.query_params)
        school = self.get_scoped_school()
        month = query.get("month") or school_today(school).replace(day=1)
        teachers = filter_teachers(
            teachers_for_month(school, month), query.get("status"), query["search"]
        )
        page = self.paginate_queryset(teachers)
        response = self.get_paginated_response(TeacherSalarySerializer(page, many=True).data)
        response.data.update(month=format_month(month), **month_totals(school, month))
        return response

    @extend_schema(
        summary="Historique des salaires, annulés compris",
        parameters=[SalaryHistoryQuerySerializer],
        responses=SalaryPaymentSerializer(many=True),
    )
    def history(self, request):
        query = _validated(SalaryHistoryQuerySerializer, request.query_params)
        page = self.paginate_queryset(
            self.get_queryset().filter(**query).order_by("-paid_at", "id")
        )
        return self.get_paginated_response(SalaryPaymentSerializer(page, many=True).data)

    @extend_schema(
        summary="Payer un salaire (rejouable sans doublon)",
        parameters=[
            OpenApiParameter(HEADER, OpenApiTypes.UUID, OpenApiParameter.HEADER, required=True)
        ],
        request=SalaryWriteSerializer,
        responses={201: SalaryPaymentSerializer, 200: SalaryPaymentSerializer},
    )
    def pay(self, request):
        key = get_idempotency_key(request)
        data = _validated(SalaryWriteSerializer, request.data)
        school = self.get_scoped_school()

        def operation():
            return 201, self._shown(record_salary(school, data, key, request))

        return run_idempotent(request, school, key, operation)

    @extend_schema(
        summary="Annuler un salaire, définitivement",
        request=CancelSerializer,
        responses=SalaryPaymentSerializer,
    )
    def cancel(self, request, pk=None):
        payment = self.get_object()
        cancel_salary(payment, _validated(CancelSerializer, request.data)["reason"], request)
        return Response(self._shown(payment))


@extend_schema_view(list=extend_schema(summary="Mes salaires (enseignant connecté)"))
class OwnSalaryViewSet(TenantScopedViewSetMixin, mixins.ListModelMixin, GenericViewSet):
    """Versements de l'enseignant connecté, et de lui seul : aucun paramètre ne
    permet d'en désigner un autre."""

    queryset = SalaryPayment.objects.prefetch_related("lines").order_by("-month", "-paid_at", "id")
    serializer_class = OwnSalarySerializer
    permission_classes = [IsAuthenticated, SchoolIsActive, IsTeacher]
    pagination_class = StandardPagination
    filter_backends = []

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return SalaryPayment.objects.none()
        return super().get_queryset().filter(teacher__user=self.request.user)

    def list(self, request, *args, **kwargs):
        """Ajoute `monthly_salary`, le montant attendu pour les mois pas encore payés."""
        response = super().list(request, *args, **kwargs)
        mine = Teacher.objects.for_school(self.get_scoped_school()).filter(user=request.user)
        response.data["monthly_salary"] = mine.values_list("monthly_salary", flat=True).first()
        return response
