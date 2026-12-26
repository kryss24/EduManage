"""École fictive volumineuse, pour les mesures de performance (docs/performance.md)."""

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.core.demo.load import PREFIX, seed_load_school
from apps.core.demo.reset import delete_demo_data
from apps.core.rls import AdminReason, admin_context
from apps.tenants.models import School

from .seed_demo_data import get_seed_password


class Command(BaseCommand):
    help = "Crée l'école « [CHARGE] » : 600 élèves, 15 classes, 72 000 notes. Développement seul."

    def add_arguments(self, parser):
        parser.add_argument("--classrooms", type=int, default=15)
        parser.add_argument("--subjects", type=int, default=20)
        parser.add_argument("--students", type=int, default=600)
        parser.add_argument(
            "--reset", action="store_true", help="Supprime l'école « [CHARGE] » et s'arrête."
        )

    @admin_context(AdminReason.MAINTENANCE)
    def handle(self, *args, **options):
        # Sans option pour passer outre : cette école n'a rien à faire en production.
        if not settings.DEBUG:
            raise CommandError("Commande réservée au développement (DEBUG=True).")
        with transaction.atomic():
            if options["reset"]:
                summary = delete_demo_data(PREFIX)
            elif School.objects.filter(name__startswith=PREFIX).exists():
                raise CommandError("L'école « [CHARGE] » existe déjà : la supprimer par --reset.")
            else:
                sizes = {key: options[key] for key in ("classrooms", "subjects", "students")}
                summary = seed_load_school(get_seed_password(), **sizes)
        for key, value in summary.items():
            self.stdout.write(f"  {key}: {value}")
