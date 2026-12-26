"""Jeu de données de démonstration, idempotent et déterministe.

Crée deux écoles ``[DEMO] ...`` afin de pouvoir tester l'isolation entre
tenants en conditions proches du réel. Relancer la commande ne crée pas de
doublons : chaque entité est retrouvée via une clé naturelle stable
(matricule, email, libellé...).
"""

from os import environ

from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.core.demo import delete_demo_data, seed_demo_data
from apps.core.rls import AdminReason, admin_context

# Valeur d'exemple de .env.example : son usage tel quel doit être refusé.
PLACEHOLDER_PASSWORD = "CHANGE_ME_avant_de_lancer_le_seed"


def get_seed_password() -> str:
    """`SEED_USER_PASSWORD`, refusé s'il est absent, faible ou laissé à l'exemple."""
    password = environ.get("SEED_USER_PASSWORD", "")
    if not password:
        raise CommandError(
            "SEED_USER_PASSWORD est obligatoire pour lancer le seed (voir .env.example)."
        )
    if password == PLACEHOLDER_PASSWORD:
        raise CommandError(
            "SEED_USER_PASSWORD a encore sa valeur d'exemple : définissez un vrai mot de passe."
        )
    try:
        validate_password(password)
    except DjangoValidationError as exc:
        raise CommandError(
            "SEED_USER_PASSWORD ne respecte pas les règles de mot de passe : "
            + " ".join(exc.messages)
        ) from exc
    return password


class Command(BaseCommand):
    help = "Crée (ou met à jour) un jeu de données de démonstration pour deux écoles."

    def add_arguments(self, parser):
        parser.add_argument(
            "--force",
            action="store_true",
            help="Autorise l'exécution même si DEBUG=False.",
        )
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Supprime uniquement les données de démo (écoles '[DEMO] ...') et s'arrête.",
        )

    @admin_context(AdminReason.MAINTENANCE)
    def handle(self, *args, **options):
        if options["reset"]:
            with transaction.atomic():
                counts = delete_demo_data()
            self.stdout.write(self.style.SUCCESS("Données de démonstration supprimées :"))
            for key, value in counts.items():
                self.stdout.write(f"  {key}: {value}")
            return

        if not settings.DEBUG and not options["force"]:
            raise CommandError(
                "Cette commande ne doit pas être exécutée avec DEBUG=False (utilisez --force si "
                "vous savez ce que vous faites)."
            )

        password = get_seed_password()

        with transaction.atomic():
            summary = seed_demo_data(password)

        self.stdout.write(self.style.SUCCESS("Jeu de données de démonstration prêt :"))
        for key, value in summary.items():
            self.stdout.write(f"  {key}: {value}")
