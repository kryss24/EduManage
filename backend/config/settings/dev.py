"""Réglages de développement local."""

from .base import *  # noqa: F401,F403
from .base import build_mailers, env

DEBUG = env.bool("DEBUG", default=True)

ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=["localhost", "127.0.0.1"])

CORS_ALLOWED_ORIGINS = env.list(
    "CORS_ALLOWED_ORIGINS",
    default=["http://localhost:3000", "http://127.0.0.1:3000"],
)

# Pas de HTTPS en local : le cookie de refresh doit rester lisible par le
# navigateur en clair (http://localhost...).
AUTH_COOKIE_SECURE = env.bool("AUTH_COOKIE_SECURE", default=False)

ADMIN_ENABLED = True

# Les e-mails s'affichent dans la console, liens compris.
MAILERS = build_mailers(
    env("EMAIL_BACKEND", default="django.core.mail.backends.console.EmailBackend")
)
