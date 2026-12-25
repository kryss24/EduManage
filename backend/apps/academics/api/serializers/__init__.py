"""Serializers pour le calendrier scolaire et la structure des classes."""

from .classrooms import ClassroomSerializer
from .context import AcademicContextSerializer
from .guardians import AttachGuardianSerializer, GuardianSerializer, StudentGuardianSerializer
from .levels import LevelSerializer
from .sequences import SequencePeriodSerializer, SequenceSerializer
from .students import (
    PhotoUploadSerializer,
    PhotoUrlSerializer,
    StudentDetailSerializer,
    StudentListSerializer,
    StudentWriteSerializer,
    StudentWrittenSerializer,
)
from .years import AcademicYearSerializer

__all__ = [
    "AttachGuardianSerializer",
    "GuardianSerializer",
    "PhotoUploadSerializer",
    "PhotoUrlSerializer",
    "StudentDetailSerializer",
    "StudentGuardianSerializer",
    "StudentListSerializer",
    "StudentWriteSerializer",
    "StudentWrittenSerializer",
    "AcademicContextSerializer",
    "AcademicYearSerializer",
    "ClassroomSerializer",
    "LevelSerializer",
    "SequencePeriodSerializer",
    "SequenceSerializer",
]
