"""Limitation de débit par adresse e-mail visée."""

import hashlib

from rest_framework.throttling import SimpleRateThrottle


class EmailThrottle(SimpleRateThrottle):
    """Compte les demandes par adresse e-mail visée, connue ou non : un 429 ne révèle rien."""

    def get_cache_key(self, request, view):
        data = request.data if isinstance(request.data, dict) else {}
        email = str(data.get("email", "")).strip().lower()
        if not email:
            return None
        digest = hashlib.sha256(email.encode()).hexdigest()
        return self.cache_format % {"scope": self.scope, "ident": digest}


class PasswordResetEmailThrottle(EmailThrottle):
    """Empêche de noyer une boîte aux lettres depuis plusieurs adresses IP."""

    scope = "password_reset_email"


class LoginEmailThrottle(EmailThrottle):
    """Protège un compte attaqué depuis plusieurs adresses IP.

    La limite par adresse IP doit rester large : toute une école en partage une.
    """

    scope = "login_email"
