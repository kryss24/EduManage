"""Écarts acceptés pour un temps : `"MÉTHODE /route/"` → raison et ticket.

Un écart corrigé mais encore listé fait échouer la CI (`xfail` strict).
"""

KNOWN_FAILURES: dict[str, str] = {}
