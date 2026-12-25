"""Filtres des pensions et des paiements."""

import datetime

import django_filters

from apps.academics.api.services.context import school_midnight
from apps.finance.models import FeeConfig, Payment


class FeeConfigFilter(django_filters.FilterSet):
    """Un identifiant inconnu ou d'une autre école donne une liste vide."""

    academic_year = django_filters.UUIDFilter(field_name="academic_year")
    classroom = django_filters.UUIDFilter(field_name="classroom")

    class Meta:
        model = FeeConfig
        fields = []


class PaymentFilter(django_filters.FilterSet):
    """Dates évaluées à l'heure de l'école, bornes comprises."""

    academic_year = django_filters.UUIDFilter(field_name="installment__fee_config__academic_year")
    classroom = django_filters.UUIDFilter(field_name="installment__fee_config__classroom")
    student = django_filters.UUIDFilter(field_name="student")
    status = django_filters.ChoiceFilter(choices=Payment.Status.choices)
    entry_type = django_filters.ChoiceFilter(
        choices=[("INCOME", "Entrée"), ("EXPENSE", "Sortie")], method="filter_entry_type"
    )
    date_from = django_filters.DateFilter(method="filter_date_from")
    date_to = django_filters.DateFilter(method="filter_date_to")

    class Meta:
        model = Payment
        fields = []

    @property
    def school(self):
        return self.request.parser_context["view"].get_scoped_school()

    def filter_entry_type(self, queryset, name, value):
        return queryset if value == "INCOME" else queryset.none()

    def filter_date_from(self, queryset, name, value):
        return queryset.filter(paid_at__gte=school_midnight(self.school, value))

    def filter_date_to(self, queryset, name, value):
        next_day = value + datetime.timedelta(days=1)
        return queryset.filter(paid_at__lt=school_midnight(self.school, next_day))
