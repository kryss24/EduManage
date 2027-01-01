"""Services métier pour le calendrier scolaire et la structure des classes.

Toute la logique métier (activation, archivage, génération des séquences,
création des niveaux par défaut, contexte, suppressions protégées) réside ici.
"""

from .assignments import assign_teacher, replace_teacher, unassign_teacher
from .classrooms import delete_classroom
from .context import get_academic_context, school_today
from .errors import AcademicConflictError, YearArchivedError, check_year_not_archived
from .guardians import attach_guardian, detach_guardian, update_guardian
from .levels import DEFAULT_LEVELS, create_default_levels, delete_level
from .sequences import delete_sequence, generate_sequences_for_year
from .students import (
    create_student,
    delete_photo,
    delete_student,
    save_photo,
    update_student,
)
from .subjects import create_subject, create_subjects, delete_subject, update_subject
from .teachers import create_teacher, delete_teacher, update_teacher
from .years import (
    activate_academic_year,
    archive_academic_year,
    delete_academic_year,
    set_debts_waived,
)

__all__ = [
    "assign_teacher",
    "create_subject",
    "create_subjects",
    "create_teacher",
    "delete_subject",
    "delete_teacher",
    "replace_teacher",
    "unassign_teacher",
    "update_subject",
    "update_teacher",
    "attach_guardian",
    "create_student",
    "delete_photo",
    "delete_student",
    "detach_guardian",
    "save_photo",
    "school_today",
    "update_guardian",
    "update_student",
    "AcademicConflictError",
    "DEFAULT_LEVELS",
    "YearArchivedError",
    "activate_academic_year",
    "archive_academic_year",
    "check_year_not_archived",
    "create_default_levels",
    "delete_academic_year",
    "set_debts_waived",
    "delete_classroom",
    "delete_level",
    "delete_sequence",
    "generate_sequences_for_year",
    "get_academic_context",
]
