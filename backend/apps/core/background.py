"""Exécution d'un travail court hors du cycle requête/réponse.

Sert à l'envoi des e-mails : la réponse HTTP ne dépend ni de la lenteur du
serveur SMTP, ni de l'existence du compte visé. Il n'y a ni Redis ni file
persistante : un travail en attente est perdu si le processus est tué
brutalement (un arrêt normal attend la fin des envois).
"""

import logging
from concurrent.futures import ThreadPoolExecutor

from django.conf import settings
from django.db import connections

logger = logging.getLogger("security")

_executor = ThreadPoolExecutor(max_workers=2, thread_name_prefix="background")


def _run(func, args):
    try:
        func(*args)
    except Exception as exc:
        # Seulement le type : le message ou la trace pourraient contenir un
        # lien à usage unique ou une adresse e-mail.
        logger.error(
            "background_task_failed",
            extra={
                "event": "background_task_failed",
                "task": func.__name__,
                "error_type": type(exc).__name__,
            },
        )


def _run_in_thread(func, args):
    try:
        _run(func, args)
    finally:
        connections.close_all()


def run_in_background(func, *args):
    """Lance `func(*args)` dans un fil séparé (immédiatement si
    `BACKGROUND_TASKS_EAGER`, utilisé par les tests)."""
    if settings.BACKGROUND_TASKS_EAGER:
        _run(func, args)
    else:
        _executor.submit(_run_in_thread, func, args)
