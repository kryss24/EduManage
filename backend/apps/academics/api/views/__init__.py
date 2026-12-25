"""Vues DRF pour le calendrier scolaire et la structure des classes."""

from .classrooms import ClassroomViewSet
from .context import AcademicContextView
from .guardians import GuardianViewSet
from .levels import LevelViewSet
from .sequences import SequenceViewSet
from .students import StudentViewSet
from .years import AcademicYearViewSet

__all__ = [
    "GuardianViewSet",
    "StudentViewSet",
    "AcademicContextView",
    "AcademicYearViewSet",
    "ClassroomViewSet",
    "LevelViewSet",
    "SequenceViewSet",
]
