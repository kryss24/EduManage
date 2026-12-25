"""Vues des paiements, des reçus et de la situation des élèves."""

from django.shortcuts import get_object_or_404
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import filters
from rest_framework.exceptions import NotFound
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.serializers import UUIDField
from rest_framework.viewsets import GenericViewSet, ReadOnlyModelViewSet

from apps.academics.api.services.context import school_today
from apps.accounts.features import AccessLevel
from apps.accounts.models import User
from apps.accounts.permissions import HasFeatureAccess
from apps.accounts.scoping import students_visible_to
from apps.core.filters import StrictOrderingFilter
from apps.core.idempotency import HEADER, get_idempotency_key, run_idempotent
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin
from apps.finance.models import Payment
from apps.finance.receipts import is_authentic
from apps.tenants.school_settings import get_school_settings

from .filters import PaymentFilter
from .payment_queries import (
    check_classroom,
    financial_summary,
    payments_visible_to,
    school_years,
    select_year,
    student_accounts,
    year_classrooms,
)
from .payment_serializers import (
    AccountDetailSerializer,
    AccountRowSerializer,
    CancelSerializer,
    ClassroomOptionSerializer,
    FinancialSummarySerializer,
    PaymentSerializer,
    PaymentWriteSerializer,
    ReceiptDetailSerializer,
    StudentsQuerySerializer,
    SummaryScopeSerializer,
    VerificationSerializer,
    VerifyQuerySerializer,
    YearQuerySerializer,
)
from .payment_services import cancel_payment, record_payment
from .serializers import FeeYearSerializer


class PaymentAccessMixin(TenantScopedViewSetMixin):
    """Droits, école et élèves visibles, communs aux deux vues."""

    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "tuition_payments"
    pagination_class = StandardPagination

    def _validated(self, serializer_class, data):
        serializer = serializer_class(data=data, context=self.get_serializer_context())
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data

    def _query(self, serializer_class):
        return self._validated(serializer_class, self.request.query_params)

    def _visible_student(self, student_id):
        students = students_visible_to(self.request.user, self.get_scoped_school())
        return get_object_or_404(students, pk=student_id)


@extend_schema_view(list=extend_schema(summary="Historique des paiements, annulés compris"))
class PaymentViewSet(PaymentAccessMixin, ReadOnlyModelViewSet):
    """Paiements : le caissier encaisse, la direction annule, le parent lit
    ceux de ses enfants. Aucune suppression."""

    queryset = Payment.objects.none()
    serializer_class = PaymentSerializer
    feature_required_levels = {"cancel": AccessLevel.ADMIN}
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, StrictOrderingFilter]
    filterset_class = PaymentFilter
    search_fields = [
        "student__last_name",
        "student__first_name",
        "student__matricule",
        "receipt__number",
        "installment__label",
        "note",
    ]
    ordering_fields = ["paid_at", "amount"]
    ordering = ["-paid_at"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Payment.objects.none()
        return payments_visible_to(self.request.user, self.get_scoped_school())

    def filter_queryset(self, queryset):
        if self.action != "list":
            return queryset
        queryset = super().filter_queryset(queryset)
        return queryset.order_by(*queryset.query.order_by, "id")

    def _shown(self, payment):
        return PaymentSerializer(self.get_queryset().get(pk=payment.pk)).data

    def list(self, request, *args, **kwargs):
        child = request.query_params.get("student")
        if child and request.user.role == User.Role.PARENT:
            self._visible_student(UUIDField().run_validation(child))
        return super().list(request, *args, **kwargs)

    @extend_schema(summary="Reçu d'un paiement", responses=ReceiptDetailSerializer)
    def retrieve(self, request, pk=None):
        context = {"settings": get_school_settings(self.get_scoped_school())}
        return Response(ReceiptDetailSerializer(self.get_object(), context=context).data)

    @extend_schema(
        summary="Encaisser un paiement (rejouable sans doublon)",
        parameters=[
            OpenApiParameter(HEADER, OpenApiTypes.UUID, OpenApiParameter.HEADER, required=True)
        ],
        request=PaymentWriteSerializer,
        responses={201: PaymentSerializer, 200: PaymentSerializer},
    )
    def create(self, request):
        key = get_idempotency_key(request)
        data = self._validated(PaymentWriteSerializer, request.data)
        school = self.get_scoped_school()

        def operation():
            return 201, self._shown(record_payment(school, data, key, request))

        return run_idempotent(request, school, key, operation)

    @extend_schema(
        summary="Annuler un paiement, définitivement",
        request=CancelSerializer,
        responses=PaymentSerializer,
    )
    def cancel(self, request, pk=None):
        payment = self.get_object()
        data = self._validated(CancelSerializer, request.data)
        cancel_payment(payment, data["reason"], request)
        return Response(self._shown(payment))

    @extend_schema(
        summary="Vérifier l'authenticité d'un reçu",
        parameters=[VerifyQuerySerializer],
        responses=VerificationSerializer,
    )
    def verify(self, request):
        """Même réponse pour un numéro inconnu et un code faux."""
        query = self._query(VerifyQuerySerializer)
        number = query["number"].strip().upper()
        payment = self.get_queryset().filter(receipt__number=number).first()
        valid = payment is not None and is_authentic(payment.receipt, query["code"])
        shown = PaymentSerializer(payment).data if valid else None
        return Response({"valid": valid, "payment": shown})


class TuitionAccountViewSet(PaymentAccessMixin, GenericViewSet):
    """Situation des élèves et synthèse. Le caissier y trouve les élèves et les
    classes sans avoir accès à leurs fiches."""

    queryset = Payment.objects.none()
    serializer_class = AccountRowSerializer
    # « Écriture » pour les vues de toute l'école : un parent n'a que la lecture.
    feature_required_levels = {"summary": AccessLevel.WRITE, "students": AccessLevel.WRITE}

    @extend_schema(
        summary="Synthèse des encaissements et du recouvrement",
        parameters=[SummaryScopeSerializer],
        responses=FinancialSummarySerializer,
    )
    def summary(self, request):
        query = self._query(SummaryScopeSerializer)
        summary = financial_summary(
            self.get_scoped_school(), query.get("academic_year"), query.get("classroom")
        )
        return Response(FinancialSummarySerializer(summary).data)

    @extend_schema(
        summary="Élèves et état de leur pension",
        parameters=[StudentsQuerySerializer],
        responses=AccountRowSerializer(many=True),
    )
    def students(self, request):
        query = self._query(StudentsQuerySerializer)
        school = self.get_scoped_school()
        years = school_years(school)
        year = select_year(years, query.get("academic_year"))
        classrooms = year_classrooms(year)
        check_classroom(classrooms, query.get("classroom"))
        accounts = student_accounts(
            school, year, classroom_id=query.get("classroom"), search=query["search"]
        )
        wanted = query.get("status")
        rows = [
            account
            for account in accounts
            if account.student.is_active and wanted in (None, account.overall_status)
        ]
        page = self.paginate_queryset(rows)
        response = self.get_paginated_response(AccountRowSerializer(page, many=True).data)
        response.data.update(
            academic_year=year and year.id,
            available_years=FeeYearSerializer(years, many=True).data,
            classrooms=ClassroomOptionSerializer(classrooms, many=True).data,
            reference_date=school_today(school),
        )
        return response

    @extend_schema(
        summary="Fiche de pension d'un élève",
        parameters=[YearQuerySerializer],
        responses=AccountDetailSerializer,
    )
    def student_status(self, request, student_id=None):
        student = self._visible_student(student_id)
        school = self.get_scoped_school()
        year_id = self._query(YearQuerySerializer).get("academic_year")
        year = select_year(school_years(school), year_id)
        accounts = student_accounts(school, year, student_id=student.id)
        if not accounts:
            raise NotFound("Cet élève n'est pas inscrit pour cette année scolaire.")
        payments = payments_visible_to(self.request.user, school).filter(
            student=student, installment__fee_config__academic_year=year
        )
        context = {
            "school": school,
            "year": year,
            "today": school_today(school),
            "payments": payments.order_by("-paid_at", "id"),
        }
        return Response(AccountDetailSerializer(accounts[0], context=context).data)
