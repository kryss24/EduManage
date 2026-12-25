"""Processus qui crée les archives de bulletins, avec la même image que l'API."""

import signal
import threading
import time

from django.core.management.base import BaseCommand
from django.db import close_old_connections

from apps.reports.exports import delete_expired, run_pending

CLEANUP_EVERY = 600  # secondes


class Command(BaseCommand):
    help = "Traite les exports en attente et supprime les archives expirées."

    def add_arguments(self, parser):
        parser.add_argument(
            "--once", action="store_true", help="Traite ce qui est en attente, puis s'arrête."
        )
        parser.add_argument(
            "--interval", type=float, default=2, help="Secondes entre deux lectures de la file."
        )

    def handle(self, *args, once, interval, **options):
        if once:
            deleted, done = delete_expired(), run_pending()
            self.stdout.write(f"{done} export(s) traité(s), {deleted} archive(s) expirée(s).")
            return
        self._stop = threading.Event()
        for signum in (signal.SIGTERM, signal.SIGINT):
            signal.signal(signum, lambda *_: self._stop.set())
        self.stdout.write("Worker démarré.")
        self._loop(interval)
        self.stdout.write("Worker arrêté.")

    def _loop(self, interval):
        """L'arrêt attend la fin de l'export en cours."""
        next_cleanup = 0
        while not self._stop.is_set():
            close_old_connections()
            if time.monotonic() >= next_cleanup:
                delete_expired()
                next_cleanup = time.monotonic() + CLEANUP_EVERY
            run_pending(self._stop.is_set)
            self._stop.wait(interval)
