"""Vues DRF pour le calendrier scolaire et la structure des classes."""

from .classrooms import ClassroomViewSet
from .context import AcademicContextView
from .levels import LevelViewSet
from .sequences import SequenceViewSet
from .years import AcademicYearViewSet

__all__ = [
    "AcademicContextView",
    "AcademicYearViewSet",
    "ClassroomViewSet",
    "LevelViewSet",
    "SequenceViewSet",
]
