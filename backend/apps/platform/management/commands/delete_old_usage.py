"""Nettoyage de la mesure d'usage, à lancer une fois par jour."""

from django.core.management.base import BaseCommand

from apps.platform.usage import delete_old_usage


class Command(BaseCommand):
    help = "Supprime la mesure d'usage plus ancienne que la durée de conservation."

    def handle(self, *args, **options):
        self.stdout.write(f"{delete_old_usage()} ligne(s) d'usage supprimée(s).")
