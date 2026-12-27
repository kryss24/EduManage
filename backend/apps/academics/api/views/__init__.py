"""Vues DRF pour le calendrier scolaire et la structure des classes."""

from .assignments import ClassroomTeacherViewSet
from .classrooms import ClassroomViewSet
from .context import AcademicContextView
from .guardians import GuardianViewSet
from .levels import LevelViewSet
from .sequences import SequenceViewSet
from .students import StudentViewSet
from .subjects import SubjectViewSet
from .teacher_schools import TeacherSchoolViewSet
from .teachers import TeacherViewSet
from .years import AcademicYearViewSet

__all__ = [
    "ClassroomTeacherViewSet",
    "SubjectViewSet",
    "TeacherSchoolViewSet",
    "TeacherViewSet",
    "GuardianViewSet",
    "StudentViewSet",
    "AcademicContextView",
    "AcademicYearViewSet",
    "ClassroomViewSet",
    "LevelViewSet",
    "SequenceViewSet",
]
