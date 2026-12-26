"""Règles figées des séquences publiées, pour les lectures qui partent des notes.

Une note publiée ne change plus ; il suffit donc de lui rendre le coefficient,
le nom de matière et la note de passage de son bulletin.

Des jointures, et non une sous-requête par note : sur 72 000 notes, la synthèse
passe de 2,5 s à 0,1 s. Un élève a au plus un bulletin par séquence et une ligne
par matière (contraintes d'unicité) : aucune note n'est donc comptée deux fois.
"""

from django.db.models import F, FilteredRelation, Q
from django.db.models.functions import Coalesce


def with_frozen_rules(grades):
    """Ajoute `coefficient` et `subject_name`, du bulletin si la note est publiée."""
    return grades.annotate(
        card=FilteredRelation(
            "student__report_cards", condition=Q(student__report_cards__sequence=F("sequence"))
        ),
        card_line=FilteredRelation("card__lines", condition=Q(card__lines__subject=F("subject"))),
    ).annotate(
        coefficient=Coalesce("card_line__coefficient", "subject__coefficient"),
        subject_name=Coalesce("card_line__subject_name", "subject__name"),
    )


def with_pass_threshold(grades, current):
    """Ajoute `pass_threshold` : celle du bulletin, sinon la valeur actuelle.

    Attend une requête déjà passée par `with_frozen_rules`.
    """
    return grades.annotate(pass_threshold=Coalesce("card__pass_threshold", current))
