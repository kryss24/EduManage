"""Réglages de gunicorn, lus automatiquement au démarrage (docs/performance.md).

Sans ce fichier, un seul processus sans fil : une requête à la fois pour toutes
les écoles.
"""

import os

# Le calcul (PDF, mots de passe) occupe un processus, l'attente un simple fil.
workers = int(os.environ.get("WEB_CONCURRENCY", 3))
threads = int(os.environ.get("WEB_THREADS", 4))
worker_class = "gthread"

timeout = int(os.environ.get("WEB_TIMEOUT", 60))
graceful_timeout = 30
# Plus long que celui du serveur placé devant (60 s pour nginx) : sinon gunicorn
# coupe parfois une connexion au moment où une requête y arrive.
keepalive = 75
