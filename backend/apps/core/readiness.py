"""Le service peut-il recevoir du trafic ? Base, migrations et cache."""

import logging
import uuid
from functools import lru_cache

from django.core.cache import cache
from django.db import connection
from django.db.migrations.loader import MigrationLoader
from django.db.migrations.recorder import MigrationRecorder

logger = logging.getLogger("security")


@lru_cache(maxsize=1)
def _known_migrations() -> frozenset:
    """Celles du code installé : elles ne changent pas tant que le processus vit."""
    return frozenset(MigrationLoader(None).disk_migrations)


def _check_migrations():
    """Interroge aussi la base : c'est elle qui garde la liste."""
    missing = _known_migrations() - set(MigrationRecorder(connection).applied_migrations())
    if missing:
        raise RuntimeError(f"{len(missing)} migration(s) non appliquée(s)")


def _check_cache():
    """Compteurs de limitation de débit : sans eux, la connexion échoue."""
    value = uuid.uuid4().hex
    cache.set("readiness", value, timeout=60)
    if cache.get("readiness") is None:
        raise RuntimeError("valeur non relue")


CHECKS = {"migrations": _check_migrations, "cache": _check_cache}


def is_ready() -> bool:
    """La cause d'un échec va dans le journal, jamais dans la réponse publique."""
    ready = True
    for name, check in CHECKS.items():
        try:
            check()
        except Exception as exc:
            logger.warning(
                "readiness_failed",
                extra={
                    "event": "readiness_failed",
                    "check": name,
                    "error_type": type(exc).__name__,
                },
            )
            ready = False
    return ready
