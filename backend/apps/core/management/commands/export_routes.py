"""Écrit `docs/routes.md` à partir du code."""

from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand

from apps.core.route_inventory import api_routes, to_markdown

ROUTES_FILE = Path(settings.BASE_DIR).parent / "docs" / "routes.md"


class Command(BaseCommand):
    help = "Recrée l'inventaire des routes, des droits et des rôles (docs/routes.md)."

    def add_arguments(self, parser):
        parser.add_argument("--output", type=Path, default=ROUTES_FILE)

    def handle(self, *args, **options):
        routes = api_routes()
        options["output"].write_text(to_markdown(routes), encoding="utf-8")
        self.stdout.write(self.style.SUCCESS(f"{len(routes)} opérations : {options['output']}"))
