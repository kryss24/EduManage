"""Lecture des réglages d'une école : seule porte d'accès pour les autres modules."""

from apps.tenants.models import School, SchoolSettings


def get_school_settings(school: School) -> SchoolSettings:
    """Réglages de l'école, ou les valeurs par défaut (non enregistrées).

    Ne crée jamais la ligne : lire ne doit pas écrire. Une requête par appel ;
    appeler une fois par requête HTTP, pas dans une boucle.
    """
    settings = SchoolSettings.objects.for_school(school).first()
    if settings is None:
        # Les valeurs par défaut s'appliquent depuis la création de l'école.
        return SchoolSettings(school=school, updated_at=school.created_at)
    settings.school = school
    return settings
