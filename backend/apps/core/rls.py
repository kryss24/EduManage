"""Contexte d'école transmis à PostgreSQL (Row-Level Security).

Les politiques (`apps.core.rls_policies`) ne montrent que les lignes de l'école
désignée par ce contexte. Sans contexte, rien n'est visible. Voir `docs/rls.md`.

Tout ce module est sans effet si `RLS_ENFORCED` est faux.
"""

from __future__ import annotations

import logging
from collections.abc import Iterator
from contextlib import contextmanager
from enum import StrEnum

from django.conf import settings
from django.db import connection, transaction
from psycopg.pq import TransactionStatus

SCHOOL_SETTING = "app.current_school_id"
BYPASS_SETTING = "app.bypass_rls"

logger = logging.getLogger("security")


class AdminReason(StrEnum):
    """Seuls motifs admis pour lire ou écrire au-delà d'une école."""

    AUTHENTICATION = "authentication"  # l'école n'est pas encore connue
    EMAIL_LOOKUP = "email_lookup"  # une adresse est unique sur toute la plateforme
    ACCESS_LINK = "access_link"  # invitation, mot de passe oublié
    OWN_PROFILE = "own_profile"  # la fiche du compte est rangée dans une seule école
    SCHOOL_ACCESS = "school_access"  # demandes et accès d'un compte à plusieurs écoles
    OWN_PASSWORD = "own_password"  # un super administrateur n'a pas d'école
    SCHOOLS = "schools"  # gestion des écoles par le super administrateur
    PHONE_ALERTS = "phone_alerts"  # un téléphone sert à toutes les écoles d'un parent
    WORKER = "worker"  # file d'attente commune à toutes les écoles
    MAINTENANCE = "maintenance"  # nettoyages et commandes d'administration


# Trop fréquents pour être journalisés, et déjà couverts par l'audit de connexion.
_ROUTINE = {AdminReason.AUTHENTICATION, AdminReason.EMAIL_LOOKUP, AdminReason.WORKER}


def _write(school_id, *, bypass: bool) -> None:
    """Valeurs locales à la transaction : elles disparaissent avec elle."""
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT set_config(%s, %s, true), set_config(%s, %s, true)",
            [
                SCHOOL_SETTING,
                str(school_id) if school_id else "",
                BYPASS_SETTING,
                "on" if bypass else "",
            ],
        )


def current_context() -> tuple[str, bool]:
    """`(école ou "", accès administratif)` tels que PostgreSQL les voit."""
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT current_setting(%s, true), current_setting(%s, true)",
            [SCHOOL_SETTING, BYPASS_SETTING],
        )
        school_id, bypass = cursor.fetchone()
    return school_id or "", bypass == "on"


def transaction_is_broken() -> bool:
    """Une erreur SQL a eu lieu : seule une annulation est encore possible."""
    if connection.needs_rollback:
        return True
    raw = connection.connection
    return raw is not None and raw.info.transaction_status == TransactionStatus.INERROR


def _log(reason: AdminReason) -> None:
    if reason not in _ROUTINE:
        logger.info("rls_admin_context", extra={"event": "rls_admin_context", "reason": reason})


def activate_school(school_id) -> None:
    """Contexte jusqu'à la fin de la requête ; `None` : plus rien n'est visible."""
    if settings.RLS_ENFORCED:
        _write(school_id, bypass=False)


def activate_schools(school_ids) -> None:
    """Contexte d'un compte relié à plusieurs écoles, jusqu'à la fin de la requête."""
    activate_school(",".join(str(school_id) for school_id in school_ids))


def activate_admin(reason: AdminReason) -> None:
    """Accès à toutes les écoles jusqu'à la fin de la requête."""
    if settings.RLS_ENFORCED:
        _log(reason)
        _write(None, bypass=True)


@contextmanager
def _context(school_id, *, bypass: bool) -> Iterator[None]:
    if not settings.RLS_ENFORCED:
        yield
        return
    if not connection.in_atomic_block:
        with transaction.atomic():
            _write(school_id, bypass=bypass)
            yield
        return
    previous_school, previous_bypass = current_context()
    _write(school_id, bypass=bypass)
    try:
        yield
    finally:
        # Une transaction en erreur sera annulée, contexte compris.
        if not transaction_is_broken():
            _write(previous_school, bypass=previous_bypass)


@contextmanager
def school_context(school_id) -> Iterator[None]:
    """Limite un bloc à une école ; ouvre une transaction s'il n'y en a pas."""
    with _context(school_id, bypass=False):
        yield


@contextmanager
def admin_context(reason: AdminReason) -> Iterator[None]:
    """Accès explicite à toutes les écoles, à garder aussi court que possible."""
    if settings.RLS_ENFORCED:
        _log(reason)
    with _context(None, bypass=True):
        yield
