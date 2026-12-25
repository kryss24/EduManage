"""Jeu de données de démonstration (commande `seed_demo_data`)."""

from .reset import delete_demo_data
from .seed import seed_demo_data

__all__ = ["delete_demo_data", "seed_demo_data"]
