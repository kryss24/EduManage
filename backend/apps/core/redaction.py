"""Masquage des données personnelles et des secrets dans un texte technique.

Dernier filet pour les journaux et Sentry : le code ne doit déjà pas y écrire
d'adresse, de téléphone ni de jeton. Un nom de personne ne se reconnaît pas dans
un texte : les endroits où il pourrait figurer sont retirés, pas masqués.
"""

import re

_RULES = [
    # Un e-mail déjà masqué (`j***n@ex.com`) est laissé tel quel.
    (re.compile(r"(?<![\w.%+*-])[\w.%+-]+@[\w-]+(?:\.[\w-]+)+"), "[e-mail]"),
    (re.compile(r"\beyJ[\w-]+\.[\w-]+(?:\.[\w-]*)?"), "[jeton]"),
    (re.compile(r"(?i)\b(bearer|basic)\s+[\w.~+/=-]+"), r"\1 [jeton]"),
    (re.compile(r"(?i)\b(postgres(?:ql)?|smtps?|https?)://[^\s/@]+@"), r"\1://[secret]@"),
    (
        re.compile(
            r"""(?ix) (["']?\b(?:\w+_)?(?:password|passwd|token|secret|api_key|signing_key)\b["']?
            \s*[:=]\s*) (?:"[^"]*"|'[^']*'|[^\s,;}&]+)"""
        ),
        r"\1[secret]",
    ),
    # PostgreSQL recopie la valeur fautive : « Key (last_name)=(…) already exists ».
    (re.compile(r"(?im)\bD[EÉ]TAIL\s*:.*$"), "[détail masqué]"),
    # Numéros camerounais (9 chiffres, 2 ou 6 en tête) et internationaux.
    (
        re.compile(r"(?<![\w-])(?:(?:\+|00)237[ -]?)?[26]\d{2}(?:[ -]?\d{2,3}){2,3}(?![\w-])"),
        "[tél]",
    ),
    (re.compile(r"(?<!\w)\+\d(?:[ .-]?\d){7,14}(?!\w)"), "[tél]"),
]


def redact(text: str) -> str:
    for pattern, replacement in _RULES:
        text = pattern.sub(replacement, text)
    return text


def redact_data(value):
    """Applique `redact` à chaque texte d'une structure JSON, clés non comprises."""
    if isinstance(value, str):
        return redact(value)
    if isinstance(value, dict):
        return {key: redact_data(item) for key, item in value.items()}
    if isinstance(value, list | tuple):
        return [redact_data(item) for item in value]
    return value
