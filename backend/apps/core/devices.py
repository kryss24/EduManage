"""Nom simple d'un appareil, montré à son propriétaire et à la direction."""

_NAMES = [("Android", "Téléphone Android"), ("iPhone", "iPhone"), ("iPad", "iPad")]


def device_name(request) -> str:
    agent = request.headers.get("User-Agent", "")
    return next((name for sign, name in _NAMES if sign in agent), "Ordinateur")
