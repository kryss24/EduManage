"""Services métier pour le calendrier scolaire et la structure des classes.

Toute la logique métier (activation, archivage, génération des séquences,
création des niveaux par défaut, contexte, suppressions protégées) réside ici.
"""

from .classrooms import delete_classroom
from .context import get_academic_context
from .errors import AcademicConflictError, YearArchivedError, check_year_not_archived
from .levels import DEFAULT_LEVELS, create_default_levels, delete_level
from .sequences import delete_sequence, generate_sequences_for_year
from .years import activate_academic_year, archive_academic_year, delete_academic_year

__all__ = [
    "AcademicConflictError",
    "DEFAULT_LEVELS",
    "YearArchivedError",
    "activate_academic_year",
    "archive_academic_year",
    "check_year_not_archived",
    "create_default_levels",
    "delete_academic_year",
    "delete_classroom",
    "delete_level",
    "delete_sequence",
    "generate_sequences_for_year",
    "get_academic_context",
]
