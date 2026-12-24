"""Limitation de débit par adresse e-mail visée."""

import hashlib

from rest_framework.throttling import SimpleRateThrottle


class PasswordResetEmailThrottle(SimpleRateThrottle):
    """Empêche de noyer une boîte aux lettres depuis plusieurs adresses IP.

    S'applique à toute adresse, connue ou non : un 429 ne révèle rien.
    """

    scope = "password_reset_email"

    def get_cache_key(self, request, view):
        data = request.data if isinstance(request.data, dict) else {}
        email = str(data.get("email", "")).strip().lower()
        if not email:
            return None
        digest = hashlib.sha256(email.encode()).hexdigest()
        return self.cache_format % {"scope": self.scope, "ident": digest}
