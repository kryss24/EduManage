"""Contrôles des présences : toutes les 15 minutes, et la nuit sur les derniers jours."""

import logging

from django.core.management.base import BaseCommand, CommandError

from apps.checks.runner import check_school, last_days
from apps.core.rls import AdminReason, admin_context, school_context
from apps.tenants.models import School
from apps.tenants.plans import limits_for

logger = logging.getLogger(__name__)
MAX_DAYS = 31


class Command(BaseCommand):
    help = "Cherche les présences à vérifier dans les écoles dont l'offre le comprend."

    def add_arguments(self, parser):
        parser.add_argument(
            "--days", type=int, default=1, help="Jours à revoir, aujourd'hui compris."
        )

    def handle(self, *args, days, **options):
        if not 1 <= days <= MAX_DAYS:
            raise CommandError(f"--days doit être compris entre 1 et {MAX_DAYS}.")
        with admin_context(AdminReason.MAINTENANCE):
            schools = [
                s for s in School.objects.filter(is_active=True) if limits_for(s).automatic_checks
            ]
        new = failed = 0
        for school in schools:
            try:
                with school_context(school.pk):
                    new += check_school(school, last_days(school, days))
            except Exception:  # une école en échec n'arrête pas les autres
                logger.exception("checks_failed", extra={"school": str(school.pk)})
                failed += 1
        if failed:
            raise CommandError(f"{failed} école(s) en échec, {new} constat(s) nouveau(x).")
        self.stdout.write(f"{len(schools)} école(s) contrôlée(s), {new} constat(s) nouveau(x).")
