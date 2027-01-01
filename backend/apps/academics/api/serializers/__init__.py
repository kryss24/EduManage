"""Serializers pour le calendrier scolaire et la structure des classes."""

from .assignments import (
    AssignTeacherSerializer,
    ClassroomTeacherSerializer,
    ClassroomTeachersResponseSerializer,
)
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
from .subjects import (
    BulkSubjectsCreatedSerializer,
    BulkSubjectsSerializer,
    SubjectSerializer,
    SubjectWriteSerializer,
)
from .teacher_schools import SchoolAnswerSerializer, TeacherSchoolsSerializer
from .teachers import (
    TeacherDetailSerializer,
    TeacherDetailWithSalarySerializer,
    TeacherSerializer,
    TeacherWithSalarySerializer,
    TeacherWriteSerializer,
)
from .years import AcademicYearSerializer, DebtsSerializer

__all__ = [
    "AssignTeacherSerializer",
    "BulkSubjectsCreatedSerializer",
    "BulkSubjectsSerializer",
    "ClassroomTeacherSerializer",
    "ClassroomTeachersResponseSerializer",
    "SubjectSerializer",
    "SubjectWriteSerializer",
    "SchoolAnswerSerializer",
    "TeacherSchoolsSerializer",
    "TeacherDetailSerializer",
    "TeacherDetailWithSalarySerializer",
    "TeacherSerializer",
    "TeacherWithSalarySerializer",
    "TeacherWriteSerializer",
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
    "DebtsSerializer",
    "ClassroomSerializer",
    "LevelSerializer",
    "SequencePeriodSerializer",
    "SequenceSerializer",
]
