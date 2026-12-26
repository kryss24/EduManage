"""Réglages de production pour une mesure locale, sans HTTPS.

Les limites de débit restent actives, donc mesurées, mais relevées : tous les
utilisateurs simulés partagent la même adresse IP et quelques comptes.
"""

from config.settings.base import *  # noqa: F401,F403
from config.settings.base import DATABASES, REST_FRAMEWORK, env

DEBUG = False
ALLOWED_HOSTS = ["127.0.0.1", "localhost"]
AUTH_COOKIE_SECURE = False
ADMIN_ENABLED = False
CORS_ALLOWED_ORIGINS = ["http://localhost:3000"]

REST_FRAMEWORK = {
    **REST_FRAMEWORK,
    "DEFAULT_THROTTLE_RATES": dict.fromkeys(
        REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"], "1000000/min"
    ),
}
for _database in DATABASES.values():
    _database["CONN_MAX_AGE"] = env.int("DB_CONN_MAX_AGE", default=60)
    _database["CONN_HEALTH_CHECKS"] = True
