"""Nettoyage des notifications anciennes, à lancer une fois par jour."""

from django.core.management.base import BaseCommand, CommandError

from apps.communications.notifications import RETENTION_DAYS, delete_old_notifications


class Command(BaseCommand):
    help = "Supprime les notifications plus anciennes que la durée de conservation."

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=RETENTION_DAYS)

    def handle(self, *args, days, **options):
        if days < 1:
            raise CommandError("--days doit être au moins égal à 1.")
        self.stdout.write(f"{delete_old_notifications(days)} notification(s) supprimée(s).")
