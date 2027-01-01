"""Relève les cours donnés par les vacataires, avant qu'un emploi du temps ne change."""

import logging
from datetime import timedelta

from django.core.management.base import BaseCommand, CommandError

from apps.core.rls import AdminReason, admin_context, school_context
from apps.payroll.hours import record_hours
from apps.payroll.lessons import payroll_of
from apps.tenants.models import School
from apps.tenants.plans import limits_for

logger = logging.getLogger(__name__)
DAYS = 3


class Command(BaseCommand):
    help = "Relève les heures des vacataires des derniers jours, école par école."

    def handle(self, *args, **options):
        with admin_context(AdminReason.MAINTENANCE):
            schools = [s for s in School.objects.filter(is_active=True) if limits_for(s).hourly_pay]
        failed = 0
        for school in schools:
            try:
                with school_context(school.pk):
                    self._record(school)
            except Exception:  # une école en échec n'arrête pas les autres
                logger.exception("record_hours_failed", extra={"school": str(school.pk)})
                failed += 1
        if failed:
            raise CommandError(f"{failed} école(s) en échec.")
        self.stdout.write(f"{len(schools)} école(s) relevée(s).")

    def _record(self, school: School) -> None:
        today = payroll_of(school, None).now.date()
        payroll = payroll_of(school, today.replace(day=1))
        record_hours(payroll, today - timedelta(days=DAYS - 1), today)
