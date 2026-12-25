"""Attribution des matricules `MAT-AAAA-NNNNN`."""

from __future__ import annotations

from apps.academics.models import MatriculeCounter, Student
from apps.tenants.models import School


def next_matricule(school: School, year: int) -> str:
    """Prochain matricule de l'école pour l'année de rentrée.

    À appeler dans la transaction de création : si elle échoue, le numéro est
    rendu, donc la suite n'a pas de trou.
    """
    MatriculeCounter.objects.get_or_create(school=school, year=year)
    counter = MatriculeCounter.objects.select_for_update().get(school=school, year=year)
    while True:
        counter.last_number += 1
        matricule = f"MAT-{year}-{counter.last_number:05d}"
        # Un matricule repris d'un ancien registre peut déjà porter ce numéro.
        if not Student.objects.filter(school=school, matricule=matricule).exists():
            break
    counter.save()
    return matricule
