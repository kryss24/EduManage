"""Filtres des pensions, des paiements et des salaires."""

import datetime

import django_filters
from django.db.models import Q

from apps.academics.api.services.context import school_midnight
from apps.academics.models import AcademicYear
from apps.finance.models import FeeConfig, Payment, SalaryPayment


class FeeConfigFilter(django_filters.FilterSet):
    """Un identifiant inconnu ou d'une autre école donne une liste vide."""

    academic_year = django_filters.UUIDFilter(field_name="academic_year")
    classroom = django_filters.UUIDFilter(field_name="classroom")

    class Meta:
        model = FeeConfig
        fields = []


class PaidAtFilterSet(django_filters.FilterSet):
    """Dates évaluées à l'heure de l'école, bornes comprises."""

    status = django_filters.ChoiceFilter(choices=Payment.Status.choices)
    entry_type = django_filters.ChoiceFilter(
        choices=[("INCOME", "Entrée"), ("EXPENSE", "Sortie")], method="filter_entry_type"
    )
    date_from = django_filters.DateFilter(method="filter_date_from")
    date_to = django_filters.DateFilter(method="filter_date_to")

    entry_type_shown = None

    @property
    def school(self):
        return self.request.parser_context["view"].get_scoped_school()

    def filter_entry_type(self, queryset, name, value):
        return queryset if value == self.entry_type_shown else queryset.none()

    def filter_date_from(self, queryset, name, value):
        return queryset.filter(paid_at__gte=school_midnight(self.school, value))

    def filter_date_to(self, queryset, name, value):
        next_day = value + datetime.timedelta(days=1)
        return queryset.filter(paid_at__lt=school_midnight(self.school, next_day))


class PaymentFilter(PaidAtFilterSet):
    """Entrées : paiements de pension."""

    entry_type_shown = "INCOME"
    academic_year = django_filters.UUIDFilter(field_name="installment__fee_config__academic_year")
    classroom = django_filters.UUIDFilter(field_name="installment__fee_config__classroom")
    student = django_filters.UUIDFilter(field_name="student")

    class Meta:
        model = Payment
        fields = []


class SalaryEntryFilter(PaidAtFilterSet):
    """Sorties : les mêmes paramètres, appliqués aux salaires."""

    entry_type_shown = "EXPENSE"
    academic_year = django_filters.UUIDFilter(method="filter_academic_year")
    # Un salaire ne concerne ni une classe ni un élève.
    classroom = django_filters.UUIDFilter(method="filter_nothing")
    student = django_filters.UUIDFilter(method="filter_nothing")
    search = django_filters.CharFilter(method="filter_search")

    class Meta:
        model = SalaryPayment
        fields = []

    def filter_academic_year(self, queryset, name, value):
        """Salaires des mois que couvre l'année scolaire."""
        year = AcademicYear.objects.for_school(self.school).filter(pk=value).first()
        if year is None:
            return queryset.none()
        first = year.start_date.replace(day=1)
        return queryset.filter(month__gte=first, month__lte=year.end_date)

    def filter_nothing(self, queryset, name, value):
        return queryset.none()

    def filter_search(self, queryset, name, value):
        for term in value.split():
            queryset = queryset.filter(
                Q(teacher__last_name__icontains=term)
                | Q(teacher__first_name__icontains=term)
                | Q(reference__icontains=term)
                | Q(note__icontains=term)
            )
        return queryset
