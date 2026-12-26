#!/usr/bin/env python
"""Utilitaire en ligne de commande de Django."""

import os
import sys

# Lancées avec le propriétaire des tables (`DATABASE_MIGRATE_URL`) : voir docs/rls.md.
OWNER_COMMANDS = {"migrate", "createcachetable", "seed_demo_data", "seed_load_data"}


def main():
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.dev")
    if len(sys.argv) > 1 and sys.argv[1] in OWNER_COMMANDS:
        os.environ["DB_OWNER_COMMAND"] = "True"
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:
        raise ImportError(
            "Impossible d'importer Django. Est-il installé et "
            "disponible dans votre PYTHONPATH ? Avez-vous activé "
            "votre environnement virtuel ?"
        ) from exc
    execute_from_command_line(sys.argv)


if __name__ == "__main__":
    main()
